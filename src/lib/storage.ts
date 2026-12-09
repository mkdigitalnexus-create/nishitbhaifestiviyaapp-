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

/**
 * Saves a Buffer under `STORAGE_ROOT/<subDir>/<filename>` and returns
 * the normalized relative path (e.g. `frames/black/blk-01.png`).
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

  return { relativePath, fileSize: info.size };
}

/**
 * Reads a file from `STORAGE_ROOT` using its normalized relative path.
 */
export async function readFileFromStorage(
  relativePath: string
): Promise<Buffer> {
  const targetFile = resolveStoragePath(relativePath);
  return readFile(targetFile);
}

/**
 * Deletes a file from `STORAGE_ROOT` if present. Returns true if deleted.
 */
export async function deleteFileFromStorage(
  relativePath: string
): Promise<boolean> {
  const targetFile = resolveStoragePath(relativePath);
  try {
    await unlink(targetFile);
    return true;
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      (error as NodeJS.ErrnoException).code === "ENOENT"
    ) {
      return false;
    }
    throw error;
  }
}

/**
 * Recursively removes a subdirectory inside `STORAGE_ROOT` if it exists.
 */
export async function removeStorageDir(relativeDir: string): Promise<void> {
  const targetDir = resolveStoragePath(relativeDir);
  await rm(targetDir, { recursive: true, force: true });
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
  const targetFile = resolveStoragePath(relativePath);
  const fileStat = await stat(targetFile);
  return { targetFile, fileStat };
}
