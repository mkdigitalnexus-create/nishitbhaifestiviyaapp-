import { execFile } from "node:child_process";
import crypto from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { ZipArchive, type ArchiverError } from "archiver";
import { type NextRequest, NextResponse } from "next/server";
import type sharp from "sharp";
import { buildBatchAssignments, sortByFileSizeAsc } from "@/lib/batch";
import {
  formatDimensionError,
  isExactRequiredDimensions,
  isSupportedImageFile,
  isSupportedVideoFile,
  REQUIRED_MEDIA_HEIGHT,
  REQUIRED_MEDIA_WIDTH,
} from "@/lib/media-spec";
import { connectToDatabase } from "@/lib/mongodb";
import { loadServerPackage } from "@/lib/server-require";
import {
  copyFileToStorage,
  deleteFileFromStorage,
  ensureLocalStorageFile,
  ensureStorageDirs,
  fromStorageUrl,
  resolveStoragePath,
  saveFileToStorage,
  toStorageUrl,
} from "@/lib/storage";
import { BatchJobModel } from "@/models/BatchJob";
import { ClientAssetModel } from "@/models/ClientAsset";
import {
  ClientFrameModel,
  type ClientFrameDocument,
  isValidCategory,
} from "@/models/ClientFrame";
import type { BatchMediaType, Category } from "@/types";

const sharpFn = loadServerPackage<typeof sharp>("sharp");
const execFileAsync = promisify(execFile);

interface SavedInputFile {
  diskPath: string;
  originalName: string;
}

function formatProcessError(error: unknown): string {
  if (!(error instanceof Error)) {
    return "Batch processing failed.";
  }

  const stderr =
    "stderr" in error && typeof (error as { stderr?: unknown }).stderr === "string"
      ? (error as { stderr: string }).stderr
      : "";

  if (stderr) {
    const meaningfulLines = stderr
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(
        (line) =>
          line.length > 0 &&
          !line.startsWith("ffmpeg version") &&
          !line.startsWith("built with") &&
          !line.startsWith("configuration:") &&
          !line.startsWith("lib") &&
          !line.startsWith("Copyright")
      );
    if (meaningfulLines.length > 0) {
      return `Video processing error: ${meaningfulLines.slice(-4).join(" | ").slice(0, 320)}`;
    }
  }

  return error.message;
}

function sanitizeZipBaseName(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/\.zip$/i, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "frameflow-batch";
}

function decodeDataUrl(dataUrl: string): Buffer | null {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return null;
  const header = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  if (header.includes(";base64")) {
    return Buffer.from(body, "base64");
  }
  return Buffer.from(decodeURIComponent(body), "utf8");
}

async function resolveFrameToDiskPath(
  urlOrPath: string,
  jobTempFramesDir: string,
  cacheKey: string
): Promise<string> {
  const relative = fromStorageUrl(urlOrPath);
  if (relative) {
    try {
      return await ensureLocalStorageFile(relative);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      throw new Error(`Missing frame for ${cacheKey} (${relative}): ${msg}`);
    }
  }

  if (urlOrPath.startsWith("data:")) {
    const buffer = decodeDataUrl(urlOrPath);
    if (!buffer) {
      throw new Error(`Invalid data URL frame asset for ${cacheKey}`);
    }
    await mkdir(jobTempFramesDir, { recursive: true });
    const pngBuffer = await sharpFn(buffer).png().toBuffer();
    const diskPath = path.join(jobTempFramesDir, `${cacheKey}.png`);
    await writeFile(diskPath, pngBuffer);
    return diskPath;
  }

  throw new Error(`Unsupported frame URL "${urlOrPath}"`);
}

async function probeVideoDimensions(
  diskPath: string
): Promise<{ width: number; height: number }> {
  const { stdout } = await execFileAsync("ffprobe", [
    "-v",
    "error",
    "-select_streams",
    "v:0",
    "-show_entries",
    "stream=width,height",
    "-of",
    "json",
    diskPath,
  ]);
  const parsed = JSON.parse(stdout) as {
    streams?: Array<{ width?: number; height?: number }>;
  };
  const stream = parsed.streams?.[0];
  if (!stream?.width || !stream?.height) {
    throw new Error("Unable to read video dimensions.");
  }
  return { width: stream.width, height: stream.height };
}

async function packDirectoryToZip(
  sourceDir: string,
  zipDiskPath: string
): Promise<void> {
  await mkdir(path.dirname(zipDiskPath), { recursive: true });

  await new Promise<void>((resolve, reject) => {
    const output = createWriteStream(zipDiskPath);
    const archive = new ZipArchive({ zlib: { level: 6 } });

    output.on("close", () => resolve());
    output.on("error", (err: Error) => reject(err));
    archive.on("warning", (err: ArchiverError) => {
      if (err.code !== "ENOENT") {
        reject(err);
      }
    });
    archive.on("error", (err: ArchiverError) => reject(err));

    archive.pipe(output);
    archive.directory(sourceDir, false);
    void archive.finalize();
  });
}

/**
 * Keeps all batches generated on `currentBatchDate` (supporting multiple batches
 * per day), while removing only previous days' customer assets, ZIPs, and jobs.
 */
async function cleanupPreviousDaysBatches(
  currentBatchDate: string
): Promise<void> {
  const [oldAssets, oldJobs] = await Promise.all([
    ClientAssetModel.find({ batchDate: { $ne: currentBatchDate } }).lean(),
    BatchJobModel.find({ date: { $ne: currentBatchDate } }).lean(),
  ]);

  const fileDeletions: Promise<boolean>[] = [];

  for (const asset of oldAssets) {
    const relPath = fromStorageUrl(asset.assetUrl);
    if (relPath) {
      fileDeletions.push(deleteFileFromStorage(relPath).catch(() => false));
    }
  }

  for (const job of oldJobs) {
    if (job.zipPath) {
      fileDeletions.push(deleteFileFromStorage(job.zipPath).catch(() => false));
    }
  }

  await Promise.all(fileDeletions);

  await Promise.all([
    ClientAssetModel.deleteMany({ batchDate: { $ne: currentBatchDate } }),
    BatchJobModel.deleteMany({ date: { $ne: currentBatchDate } }),
  ]);
}

async function processBatchJob(params: {
  jobId: string;
  mediaType: BatchMediaType;
  category: Category;
  batchDate: string;
  zipName: string;
  inputs: SavedInputFile[];
  frames: ClientFrameDocument[];
}) {
  const { jobId, mediaType, category, batchDate, zipName, inputs, frames } =
    params;
  const jobTempDir = resolveStoragePath(`temp/${jobId}`);
  const outputDir = resolveStoragePath(`temp/${jobId}/output`);
  const tempFramesDir = resolveStoragePath(`temp/${jobId}/frames`);

  try {
    await connectToDatabase();
    await mkdir(outputDir, { recursive: true });

    const assignments = buildBatchAssignments(inputs, frames);

    for (let i = 0; i < assignments.length; i += 1) {
      const assignment = assignments[i];
      const { diskPath: inputPath, originalName } = assignment.file;
      const client = assignment.frame;
      if (!client) {
        continue;
      }
      const clientIdStr = client._id.toString();

      let outputFilename: string;
      let outputPath: string;

      if (mediaType === "post") {
        const frameDiskPath = await resolveFrameToDiskPath(
          client.postFrameUrl,
          tempFramesDir,
          `post-${clientIdStr}`
        );

        const resizedFrame = await sharpFn(frameDiskPath)
          .resize(REQUIRED_MEDIA_WIDTH, REQUIRED_MEDIA_HEIGHT, { fit: "fill" })
          .png()
          .toBuffer();

        outputFilename = `output_${i + 1}_${client.separateId.toLowerCase()}.png`;
        outputPath = path.join(outputDir, outputFilename);

        await sharpFn(inputPath)
          .rotate()
          .resize(REQUIRED_MEDIA_WIDTH, REQUIRED_MEDIA_HEIGHT, { fit: "fill" })
          .composite([{ input: resizedFrame, top: 0, left: 0 }])
          .png()
          .toFile(outputPath);
      } else {
        const frameSource = client.reelFrameUrl || client.postFrameUrl;
        const frameDiskPath = await resolveFrameToDiskPath(
          frameSource,
          tempFramesDir,
          `reel-${clientIdStr}`
        );
        outputFilename = `output_${i + 1}_${client.separateId.toLowerCase()}.mp4`;
        outputPath = path.join(outputDir, outputFilename);

        const filterGraph = `[0:v]scale=${REQUIRED_MEDIA_WIDTH}:${REQUIRED_MEDIA_HEIGHT},setsar=1[base];[1:v]scale=${REQUIRED_MEDIA_WIDTH}:${REQUIRED_MEDIA_HEIGHT},setsar=1[ovr];[base][ovr]overlay=0:0`;
        await execFileAsync(
          "ffmpeg",
          [
            "-y",
            "-threads",
            "2",
            "-i",
            inputPath,
            "-i",
            frameDiskPath,
            "-filter_complex",
            filterGraph,
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-preset",
            "veryfast",
            "-threads",
            "2",
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            "-movflags",
            "+faststart",
            outputPath,
          ],
          { maxBuffer: 10 * 1024 * 1024 }
        );
      }

      // Persist an assigned copy exclusively under this customer's storage folder.
      const perClientFilename = `${batchDate}-${jobId.slice(0, 8)}-${outputFilename}`;
      const { relativePath, fileSize } = await copyFileToStorage(
        outputPath,
        `assets/${clientIdStr}`,
        perClientFilename
      );

      await ClientAssetModel.create({
        clientId: client._id,
        jobId,
        mediaType,
        category,
        batchDate,
        sourceFilename: originalName,
        outputFilename,
        assetUrl: toStorageUrl(relativePath),
        width: REQUIRED_MEDIA_WIDTH,
        height: REQUIRED_MEDIA_HEIGHT,
        fileSize,
      });

      await BatchJobModel.updateOne(
        { jobId },
        { $set: { processedCount: i + 1 } }
      );
    }

    const zipRelativePath = `zips/${zipName}_${jobId}.zip`;
    const zipDiskPath = resolveStoragePath(zipRelativePath);
    await packDirectoryToZip(outputDir, zipDiskPath);

    await BatchJobModel.updateOne(
      { jobId },
      {
        $set: {
          status: "completed",
          zipPath: zipRelativePath,
        },
      }
    );
  } catch (error) {
    const errorMessage = formatProcessError(error);
    console.error(`Batch job ${jobId} failed:`, error);
    await BatchJobModel.updateOne(
      { jobId },
      {
        $set: {
          status: "failed",
          errorMessage,
        },
      }
    ).catch(() => undefined);
  } finally {
    await rm(jobTempDir, { recursive: true, force: true }).catch(
      () => undefined
    );
  }
}

export async function POST(request: NextRequest) {
  let tempJobDirToCleanOnValidationError: string | null = null;

  try {
    const formData = await request.formData();

    const mediaTypeRaw = String(formData.get("mediaType") ?? "").trim();
    const categoryRaw = String(formData.get("category") ?? "").trim();
    const dateRaw = String(formData.get("date") ?? "").trim();
    const zipNameRaw = String(formData.get("zipName") ?? "").trim();
    const rawFiles = formData
      .getAll("files")
      .filter((entry): entry is File => entry instanceof File && entry.size > 0);

    if (mediaTypeRaw !== "post" && mediaTypeRaw !== "reel") {
      return NextResponse.json(
        { error: 'mediaType must be "post" or "reel".' },
        { status: 400 }
      );
    }

    if (!isValidCategory(categoryRaw)) {
      return NextResponse.json(
        { error: `Invalid category "${categoryRaw}".` },
        { status: 400 }
      );
    }

    if (rawFiles.length === 0) {
      return NextResponse.json(
        { error: "At least one file is required in files." },
        { status: 400 }
      );
    }

    await connectToDatabase();
    await ensureStorageDirs();

    const category: Category = categoryRaw;
    const frames = await ClientFrameModel.find({ category })
      .sort({ separateId: 1 })
      .collation({ locale: "en_US", numericOrdering: true })
      .lean();

    if (frames.length === 0) {
      return NextResponse.json(
        {
          error: `No client frames exist in category "${category}". Add at least one frame before running a batch.`,
        },
        { status: 400 }
      );
    }

    const sortedFiles = sortByFileSizeAsc(rawFiles);
    const batchDate = dateRaw || new Date().toISOString().slice(0, 10);
    const jobId = crypto.randomUUID();
    const sanitizedZipName = sanitizeZipBaseName(
      zipNameRaw || `${category}-batch`
    );

    tempJobDirToCleanOnValidationError = resolveStoragePath(`temp/${jobId}`);

    const inputs: SavedInputFile[] = [];
    for (let i = 0; i < sortedFiles.length; i += 1) {
      const file = sortedFiles[i];

      if (mediaTypeRaw === "post" && !isSupportedImageFile(file)) {
        await rm(tempJobDirToCleanOnValidationError, {
          recursive: true,
          force: true,
        }).catch(() => undefined);
        return NextResponse.json(
          {
            error: `"${file.name}" is not a supported image format (PNG, JPG, JPEG, WebP, GIF, AVIF).`,
          },
          { status: 400 }
        );
      }

      if (mediaTypeRaw === "reel" && !isSupportedVideoFile(file)) {
        await rm(tempJobDirToCleanOnValidationError, {
          recursive: true,
          force: true,
        }).catch(() => undefined);
        return NextResponse.json(
          {
            error: `"${file.name}" is not a supported video format (MP4, MOV, WebM, MKV, AVI, M4V).`,
          },
          { status: 400 }
        );
      }

      const buffer = Buffer.from(await file.arrayBuffer());

      if (mediaTypeRaw === "post") {
        try {
          const meta = await sharpFn(buffer).rotate().metadata();
          if (!isExactRequiredDimensions(meta.width, meta.height)) {
            await rm(tempJobDirToCleanOnValidationError, {
              recursive: true,
              force: true,
            }).catch(() => undefined);
            return NextResponse.json(
              {
                error: formatDimensionError(
                  `"${file.name}"`,
                  meta.width,
                  meta.height
                ),
              },
              { status: 400 }
            );
          }
        } catch (imgErr) {
          await rm(tempJobDirToCleanOnValidationError, {
            recursive: true,
            force: true,
          }).catch(() => undefined);
          return NextResponse.json(
            {
              error:
                imgErr instanceof Error
                  ? `Could not process image "${file.name}": ${imgErr.message}`
                  : `Invalid image file "${file.name}".`,
            },
            { status: 400 }
          );
        }
      }

      const prefix = String(i + 1).padStart(3, "0");
      const relPath = await saveFileToStorage(
        buffer,
        `temp/${jobId}/input`,
        `${prefix}-${file.name}`
      );
      const diskPath = resolveStoragePath(relPath);

      if (mediaTypeRaw === "reel") {
        try {
          const videoDims = await probeVideoDimensions(diskPath);
          if (!isExactRequiredDimensions(videoDims.width, videoDims.height)) {
            await rm(tempJobDirToCleanOnValidationError, {
              recursive: true,
              force: true,
            }).catch(() => undefined);
            return NextResponse.json(
              {
                error: formatDimensionError(
                  `"${file.name}"`,
                  videoDims.width,
                  videoDims.height
                ),
              },
              { status: 400 }
            );
          }
        } catch (probeErr) {
          await rm(tempJobDirToCleanOnValidationError, {
            recursive: true,
            force: true,
          }).catch(() => undefined);
          return NextResponse.json(
            {
              error:
                probeErr instanceof Error
                  ? `Could not verify ${REQUIRED_MEDIA_WIDTH}×${REQUIRED_MEDIA_HEIGHT} dimensions for "${file.name}": ${probeErr.message}`
                  : `Invalid reel video "${file.name}".`,
            },
            { status: 400 }
          );
        }
      }

      inputs.push({
        diskPath,
        originalName: file.name,
      });
    }

    // Remove previous days' batch data only (keeping same-day batches intact).
    await cleanupPreviousDaysBatches(batchDate);

    const plannedAssignments = buildBatchAssignments(inputs, frames);

    await BatchJobModel.create({
      jobId,
      mediaType: mediaTypeRaw,
      category,
      date: batchDate,
      zipName: sanitizedZipName,
      status: "processing",
      processedCount: 0,
      totalCount: plannedAssignments.length,
    });

    // Clear reference so finally-style errors don't delete active job temp dir
    tempJobDirToCleanOnValidationError = null;

    // Run processing asynchronously after returning 202 Accepted.
    void processBatchJob({
      jobId,
      mediaType: mediaTypeRaw,
      category,
      batchDate,
      zipName: sanitizedZipName,
      inputs,
      frames,
    });

    return NextResponse.json({ jobId }, { status: 202 });
  } catch (error) {
    if (tempJobDirToCleanOnValidationError) {
      await rm(tempJobDirToCleanOnValidationError, {
        recursive: true,
        force: true,
      }).catch(() => undefined);
    }
    console.error("POST /api/batch/process error:", error);
    return NextResponse.json(
      { error: "Failed to start batch processing job." },
      { status: 500 }
    );
  }
}
