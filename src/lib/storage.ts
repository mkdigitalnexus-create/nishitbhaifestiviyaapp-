import {
  copyFile,
  mkdir,
  readFile,
  rm,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { connectToDatabase } from "@/lib/mongodb";
import { StoredFileModel } from "@/models/StoredFile";

const MAX_MONGO_FILE_BYTES = 14 * 1024 * 1024;

function resolveConfiguredStorageRoot(): string {
  const configured = process.env.STORAGE_ROOT?.trim();

  // Vercel serverless functions have a read-only /var/task filesystem; only /tmp is writable.
  if (process.env.VERCEL) {
    if (
      configured &&
      (configured === "/tmp" || configured.startsWith("/tmp/"))
    ) {
      return path.resolve(/*turbopackIgnore: true*/ configured);
    }
    return path.resolve(/*turbopackIgnore: true*/ "/tmp", "frameflow-storage");
  }

  return path.resolve(
    /*turbopackIgnore: true*/ configured ||
      path.join(/*turbopackIgnore: true*/ process.cwd(), "storage")
  );
}

export const STORAGE_ROOT = resolveConfiguredStorageRoot();

export const STORAGE_SUBDIRS = [
  "frames/black",
  "frames/white",
  "frames/politics",
  "frames/gujarati",
  "assets",
  "zips",
  "stories",
  "temp",
] as const;

export type StorageSubDir = (typeof STORAGE_SUBDIRS)[number] | (string & {});

const CONTENT_TYPE_MAP: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".zip": "application/zip",
  ".json": "application/json; charset=utf-8",
};

function normalizeSubDirSegments(subDir: string): string[] {
  const segments = subDir
    .replace(/\\/g, "/")
    .split("/")
    .map((segment) => segment.trim())
    .filter(Boolean);

  if (segments.some((segment) => segment === "." || segment === "..")) {
    throw new Error(`Invalid storage path segment in "${subDir}"`);
  }

  return segments;
}

export function sanitizeStorageFilename(filename: string): string {
  const baseName = path.basename(filename).trim();
  const sanitized = baseName.replace(/[^a-zA-Z0-9._-]+/g, "-");
  if (!sanitized || sanitized === "." || sanitized === "..") {
    throw new Error(`Invalid storage filename: "${filename}"`);
  }
  return sanitized;
}

/**
 * Safely resolves a relative path inside STORAGE_ROOT, rejecting path traversal.
 */
export function resolveStoragePath(relativePath: string): string {
  const cleanSegments = normalizeSubDirSegments(relativePath);
  const resolved = path.resolve(STORAGE_ROOT, ...cleanSegments);
  const rootWithSep = STORAGE_ROOT.endsWith(path.sep)
    ? STORAGE_ROOT
    : `${STORAGE_ROOT}${path.sep}`;

  if (resolved !== STORAGE_ROOT && !resolved.startsWith(rootWithSep)) {
    throw new Error(`Path escapes STORAGE_ROOT: "${relativePath}"`);
  }

  return resolved;
}

/**
 * Creates all required FrameFlow Studio storage directories if missing.
 */
export async function ensureStorageDirs(): Promise<void> {
  await Promise.all(
    STORAGE_SUBDIRS.map((dir) =>
      mkdir(resolveStoragePath(dir), { recursive: true })
    )
  );
}

function normalizeRelativePath(relativePath: string): string {
  const segments = normalizeSubDirSegments(relativePath);
  if (segments.length === 0) {
    throw new Error(`Invalid storage path: "${relativePath}"`);
  }
  return path.posix.join(...segments);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toNodeBuffer(value: unknown): Buffer {
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof Uint8Array) return Buffer.from(value);
  if (
    value &&
    typeof value === "object" &&
    "value" in value &&
    typeof (value as { value: unknown }).value === "function"
  ) {
    const raw = (value as { value: (asRaw?: boolean) => unknown }).value(true);
    if (Buffer.isBuffer(raw) || raw instanceof Uint8Array) {
      return Buffer.from(raw);
    }
  }
  if (
    value &&
    typeof value === "object" &&
    "buffer" in value &&
    (value as { buffer: unknown }).buffer instanceof Uint8Array
  ) {
    return Buffer.from((value as { buffer: Uint8Array }).buffer);
  }
  throw new Error("Invalid binary payload stored in database.");
}

async function persistFileToDatabase(
  relativePath: string,
  buffer: Buffer
): Promise<void> {
  if (buffer.length > MAX_MONGO_FILE_BYTES) {
    return;
  }

  const normalized = normalizeRelativePath(relativePath);
  if (normalized === "temp" || normalized.startsWith("temp/")) {
    return;
  }

  await connectToDatabase();
  await StoredFileModel.updateOne(
    { path: normalized },
    {
      $set: {
        contentType: getContentType(normalized),
        size: buffer.length,
        data: buffer,
      },
    },
    { upsert: true }
  );
}

/**
 * Ensures a file exists on local/tmp disk (`STORAGE_ROOT`), restoring it from
 * MongoDB (`StoredFileModel`) if the ephemeral filesystem lost it.
 */
export async function ensureLocalStorageFile(
  relativePath: string
): Promise<string> {
  const normalized = normalizeRelativePath(relativePath);
  const targetFile = resolveStoragePath(normalized);

  try {
    await stat(targetFile);
    return targetFile;
  } catch (error) {
    const isNotFound =
      error instanceof Error &&
      "code" in error &&
      (error as NodeJS.ErrnoException).code === "ENOENT";
    if (!isNotFound) {
      throw error;
    }
  }

  await connectToDatabase();
  const stored = await StoredFileModel.findOne({ path: normalized }).select({
    data: 1,
    _id: 0,
  });

  if (!stored?.data) {
    const missingErr = new Error(
      `File "${normalized}" is missing from ephemeral storage and was not found in the database. Re-upload this frame via Edit Client to persist it.`
    ) as NodeJS.ErrnoException;
    missingErr.code = "ENOENT";
    throw missingErr;
  }

  const buffer = toNodeBuffer(stored.data);
  await mkdir(path.dirname(targetFile), { recursive: true });
  await writeFile(targetFile, buffer);

  return targetFile;
}

/**
 * Saves a Buffer under `STORAGE_ROOT/<subDir>/<filename>` and persists a copy
 * in MongoDB (up to 14 MB) so serverless /tmp restarts can self-heal.
 */
export async function saveFileToStorage(
  buffer: Buffer,
  subDir: StorageSubDir,
  filename: string
): Promise<string> {
  const dirSegments = normalizeSubDirSegments(subDir);
  const safeFilename = sanitizeStorageFilename(filename);
  const relativePath = path.posix.join(...dirSegments, safeFilename);
  const targetDir = resolveStoragePath(path.posix.join(...dirSegments));
  const targetFile = resolveStoragePath(relativePath);

  await mkdir(targetDir, { recursive: true });
  await writeFile(targetFile, buffer);
  await persistFileToDatabase(relativePath, buffer);

  return relativePath;
}

/**
 * Copies a file on disk into `STORAGE_ROOT/<subDir>/<filename>` and returns
 * the normalized relative path and byte size.
 */
export async function copyFileToStorage(
  sourceDiskPath: string,
  subDir: StorageSubDir,
  filename: string
): Promise<{ relativePath: string; fileSize: number }> {
  const dirSegments = normalizeSubDirSegments(subDir);
  const safeFilename = sanitizeStorageFilename(filename);
  const relativePath = path.posix.join(...dirSegments, safeFilename);
  const targetDir = resolveStoragePath(path.posix.join(...dirSegments));
  const targetFile = resolveStoragePath(relativePath);

  await mkdir(targetDir, { recursive: true });
  await copyFile(sourceDiskPath, targetFile);
  const info = await stat(targetFile);

  if (info.size <= MAX_MONGO_FILE_BYTES) {
    const buffer = await readFile(targetFile);
    await persistFileToDatabase(relativePath, buffer);
  }

  return { relativePath, fileSize: info.size };
}

/**
 * Reads a file from `STORAGE_ROOT` (hydrating from MongoDB if missing locally).
 */
export async function readFileFromStorage(
  relativePath: string
): Promise<Buffer> {
  const targetFile = await ensureLocalStorageFile(relativePath);
  return readFile(targetFile);
}

/**
 * Deletes a file from `STORAGE_ROOT` and MongoDB if present. Returns true if deleted.
 */
export async function deleteFileFromStorage(
  relativePath: string
): Promise<boolean> {
  const normalized = normalizeRelativePath(relativePath);
  const targetFile = resolveStoragePath(normalized);
  let deletedLocal = false;

  try {
    await unlink(targetFile);
    deletedLocal = true;
  } catch (error) {
    if (
      !(
        error instanceof Error &&
        "code" in error &&
        (error as NodeJS.ErrnoException).code === "ENOENT"
      )
    ) {
      throw error;
    }
  }

  await connectToDatabase();
  const dbResult = await StoredFileModel.deleteOne({ path: normalized });
  return deletedLocal || (dbResult.deletedCount ?? 0) > 0;
}

/**
 * Recursively removes a subdirectory inside `STORAGE_ROOT` and its DB records.
 */
export async function removeStorageDir(relativeDir: string): Promise<void> {
  const normalizedDir = normalizeRelativePath(relativeDir);
  const targetDir = resolveStoragePath(normalizedDir);
  await rm(targetDir, { recursive: true, force: true });

  await connectToDatabase();
  await StoredFileModel.deleteMany({
    path: new RegExp(`^${escapeRegExp(normalizedDir)}(?:/|$)`),
  });
}

export function toStorageUrl(relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  return `/api/storage/${normalized}`;
}

export function fromStorageUrl(urlOrPath: string): string | null {
  if (!urlOrPath) return null;
  if (
    urlOrPath.startsWith("data:") ||
    urlOrPath.startsWith("blob:") ||
    urlOrPath.startsWith("http://") ||
    urlOrPath.startsWith("https://")
  ) {
    return null;
  }
  const stripped = urlOrPath.replace(/^\/api\/storage\//, "").replace(/^\/+/, "");
  return stripped || null;
}

export function getContentType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return CONTENT_TYPE_MAP[ext] ?? "application/octet-stream";
}

export async function statStorageFile(relativePath: string) {
  const targetFile = await ensureLocalStorageFile(relativePath);
  const fileStat = await stat(targetFile);
  return { targetFile, fileStat };
}
