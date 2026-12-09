import { PassThrough, Readable } from "node:stream";
import { ZipArchive, type ArchiverError } from "archiver";
import { type NextRequest, NextResponse } from "next/server";
import {
  MOBILE_CORS_HEADERS,
  mobileOptionsResponse,
} from "@/lib/mobile-customer";
import { connectToDatabase, mongoose } from "@/lib/mongodb";
import { fromStorageUrl, statStorageFile } from "@/lib/storage";
import { ClientAssetModel } from "@/models/ClientAsset";
import { ClientFrameModel } from "@/models/ClientFrame";

const DOWNLOAD_CORS_HEADERS: Record<string, string> = {
  ...MOBILE_CORS_HEADERS,
  "Access-Control-Expose-Headers": "Content-Disposition",
};

export function OPTIONS() {
  return mobileOptionsResponse();
}

function sanitizeFilenameSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "customer";
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { error: "Invalid client ID." },
        { status: 400, headers: DOWNLOAD_CORS_HEADERS }
      );
    }

    await connectToDatabase();

    const clientDoc = await ClientFrameModel.findById(id).lean();
    if (!clientDoc) {
      return NextResponse.json(
        { error: "Customer not found." },
        { status: 404, headers: DOWNLOAD_CORS_HEADERS }
      );
    }

    const searchParams = request.nextUrl.searchParams;
    const mediaTypeParam = searchParams.get("mediaType")?.trim() ?? "";
    const jobIdParam = searchParams.get("jobId")?.trim() ?? "";

    const filter: Record<string, unknown> = { clientId: clientDoc._id };
    if (mediaTypeParam === "post" || mediaTypeParam === "reel") {
      filter.mediaType = mediaTypeParam;
    }
    if (jobIdParam) {
      filter.jobId = jobIdParam;
    }

    const assets = await ClientAssetModel.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    if (assets.length === 0) {
      return NextResponse.json(
        { error: "No assigned assets available to download for this customer." },
        { status: 404, headers: DOWNLOAD_CORS_HEADERS }
      );
    }

    const existingEntries: { diskPath: string; entryName: string }[] = [];
    for (let i = 0; i < assets.length; i += 1) {
      const asset = assets[i];
      const relPath = fromStorageUrl(asset.assetUrl);
      if (!relPath) continue;
      try {
        const { targetFile, fileStat } = await statStorageFile(relPath);
        if (fileStat.isFile()) {
          const datePrefix = asset.batchDate ? `${asset.batchDate}_` : "";
          existingEntries.push({
            diskPath: targetFile,
            entryName: `${datePrefix}${String(i + 1).padStart(2, "0")}-${asset.outputFilename}`,
          });
        }
      } catch {
        // Skip missing files gracefully
      }
    }

    if (existingEntries.length === 0) {
      return NextResponse.json(
        { error: "Customer asset files were not found on disk." },
        { status: 404, headers: DOWNLOAD_CORS_HEADERS }
      );
    }

    const passThrough = new PassThrough();
    const archive = new ZipArchive({ zlib: { level: 6 } });

    archive.on("warning", (err: ArchiverError) => {
      if (err.code !== "ENOENT") {
        passThrough.destroy(err);
      }
    });
    archive.on("error", (err: ArchiverError) => {
      passThrough.destroy(err);
    });

    archive.pipe(passThrough);
    for (const entry of existingEntries) {
      archive.file(entry.diskPath, { name: entry.entryName });
    }
    void archive.finalize();

    const webStream = Readable.toWeb(passThrough) as ReadableStream;
    const downloadSlug = sanitizeFilenameSlug(
      `${clientDoc.separateId}-${clientDoc.companyName}`
    );

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        ...DOWNLOAD_CORS_HEADERS,
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${downloadSlug}-assets.zip"`,
      },
    });
  } catch (error) {
    console.error("GET /api/clients/[id]/assets/download error:", error);
    return NextResponse.json(
      { error: "Failed to build customer asset ZIP." },
      { status: 500, headers: DOWNLOAD_CORS_HEADERS }
    );
  }
}
