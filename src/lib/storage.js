"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.STORAGE_SUBDIRS = exports.STORAGE_ROOT = void 0;
exports.sanitizeStorageFilename = sanitizeStorageFilename;
exports.resolveStoragePath = resolveStoragePath;
exports.ensureStorageDirs = ensureStorageDirs;
exports.ensureLocalStorageFile = ensureLocalStorageFile;
exports.saveFileToStorage = saveFileToStorage;
exports.copyFileToStorage = copyFileToStorage;
exports.readFileFromStorage = readFileFromStorage;
exports.deleteFileFromStorage = deleteFileFromStorage;
exports.removeStorageDir = removeStorageDir;
exports.toStorageUrl = toStorageUrl;
exports.fromStorageUrl = fromStorageUrl;
exports.getContentType = getContentType;
exports.statStorageFile = statStorageFile;
const promises_1 = require("node:fs/promises");
const node_path_1 = __importDefault(require("node:path"));
const mongodb_1 = require("@/lib/mongodb");
const StoredFile_1 = require("@/models/StoredFile");
const MAX_MONGO_FILE_BYTES = 14 * 1024 * 1024;
function resolveConfiguredStorageRoot() {
    const configured = process.env.STORAGE_ROOT?.trim();
    // Vercel serverless functions have a read-only /var/task filesystem; only /tmp is writable.
    if (process.env.VERCEL) {
        if (configured &&
            (configured === "/tmp" || configured.startsWith("/tmp/"))) {
            return node_path_1.default.resolve(/*turbopackIgnore: true*/ configured);
        }
        return node_path_1.default.resolve(/*turbopackIgnore: true*/ "/tmp", "frameflow-storage");
    }
    return node_path_1.default.resolve(
    /*turbopackIgnore: true*/ configured ||
        node_path_1.default.join(/*turbopackIgnore: true*/ process.cwd(), "storage"));
}
exports.STORAGE_ROOT = resolveConfiguredStorageRoot();
exports.STORAGE_SUBDIRS = [
    "frames/black",
    "frames/white",
    "frames/politics",
    "frames/gujarati",
    "assets",
    "zips",
    "stories",
    "temp",
];
const CONTENT_TYPE_MAP = {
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
function normalizeSubDirSegments(subDir) {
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
function sanitizeStorageFilename(filename) {
    const baseName = node_path_1.default.basename(filename).trim();
    const sanitized = baseName.replace(/[^a-zA-Z0-9._-]+/g, "-");
    if (!sanitized || sanitized === "." || sanitized === "..") {
        throw new Error(`Invalid storage filename: "${filename}"`);
    }
    return sanitized;
}
/**
 * Safely resolves a relative path inside STORAGE_ROOT, rejecting path traversal.
 */
function resolveStoragePath(relativePath) {
    const cleanSegments = normalizeSubDirSegments(relativePath);
    const resolved = node_path_1.default.resolve(exports.STORAGE_ROOT, ...cleanSegments);
    const rootWithSep = exports.STORAGE_ROOT.endsWith(node_path_1.default.sep)
        ? exports.STORAGE_ROOT
        : `${exports.STORAGE_ROOT}${node_path_1.default.sep}`;
    if (resolved !== exports.STORAGE_ROOT && !resolved.startsWith(rootWithSep)) {
        throw new Error(`Path escapes STORAGE_ROOT: "${relativePath}"`);
    }
    return resolved;
}
/**
 * Creates all required FrameFlow Studio storage directories if missing.
 */
async function ensureStorageDirs() {
    await Promise.all(exports.STORAGE_SUBDIRS.map((dir) => (0, promises_1.mkdir)(resolveStoragePath(dir), { recursive: true })));
}
function normalizeRelativePath(relativePath) {
    const segments = normalizeSubDirSegments(relativePath);
    if (segments.length === 0) {
        throw new Error(`Invalid storage path: "${relativePath}"`);
    }
    return node_path_1.default.posix.join(...segments);
}
function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function toNodeBuffer(value) {
    if (Buffer.isBuffer(value))
        return value;
    if (value instanceof Uint8Array)
        return Buffer.from(value);
    if (value &&
        typeof value === "object" &&
        "value" in value &&
        typeof value.value === "function") {
        const raw = value.value(true);
        if (Buffer.isBuffer(raw) || raw instanceof Uint8Array) {
            return Buffer.from(raw);
        }
    }
    if (value &&
        typeof value === "object" &&
        "buffer" in value &&
        value.buffer instanceof Uint8Array) {
        return Buffer.from(value.buffer);
    }
    throw new Error("Invalid binary payload stored in database.");
}
async function persistFileToDatabase(relativePath, buffer) {
    if (buffer.length > MAX_MONGO_FILE_BYTES) {
        return;
    }
    const normalized = normalizeRelativePath(relativePath);
    if (normalized === "temp" || normalized.startsWith("temp/")) {
        return;
    }
    await (0, mongodb_1.connectToDatabase)();
    await StoredFile_1.StoredFileModel.updateOne({ path: normalized }, {
        $set: {
            contentType: getContentType(normalized),
            size: buffer.length,
            data: buffer,
        },
    }, { upsert: true });
}
/**
 * Ensures a file exists on local/tmp disk (`STORAGE_ROOT`), restoring it from
 * MongoDB (`StoredFileModel`) if the ephemeral filesystem lost it.
 */
async function ensureLocalStorageFile(relativePath) {
    const normalized = normalizeRelativePath(relativePath);
    const targetFile = resolveStoragePath(normalized);
    try {
        await (0, promises_1.stat)(targetFile);
        return targetFile;
    }
    catch (error) {
        const isNotFound = error instanceof Error &&
            "code" in error &&
            error.code === "ENOENT";
        if (!isNotFound) {
            throw error;
        }
    }
    await (0, mongodb_1.connectToDatabase)();
    const stored = await StoredFile_1.StoredFileModel.findOne({ path: normalized }).select({
        data: 1,
        _id: 0,
    });
    if (!stored?.data) {
        const missingErr = new Error(`File "${normalized}" is missing from ephemeral storage and was not found in the database. Re-upload this frame via Edit Client to persist it.`);
        missingErr.code = "ENOENT";
        throw missingErr;
    }
    const buffer = toNodeBuffer(stored.data);
    await (0, promises_1.mkdir)(node_path_1.default.dirname(targetFile), { recursive: true });
    await (0, promises_1.writeFile)(targetFile, buffer);
    return targetFile;
}
/**
 * Saves a Buffer under `STORAGE_ROOT/<subDir>/<filename>` and persists a copy
 * in MongoDB (up to 14 MB) so serverless /tmp restarts can self-heal.
 */
async function saveFileToStorage(buffer, subDir, filename) {
    const dirSegments = normalizeSubDirSegments(subDir);
    const safeFilename = sanitizeStorageFilename(filename);
    const relativePath = node_path_1.default.posix.join(...dirSegments, safeFilename);
    const targetDir = resolveStoragePath(node_path_1.default.posix.join(...dirSegments));
    const targetFile = resolveStoragePath(relativePath);
    await (0, promises_1.mkdir)(targetDir, { recursive: true });
    await (0, promises_1.writeFile)(targetFile, buffer);
    await persistFileToDatabase(relativePath, buffer);
    return relativePath;
}
/**
 * Copies a file on disk into `STORAGE_ROOT/<subDir>/<filename>` and returns
 * the normalized relative path and byte size.
 */
async function copyFileToStorage(sourceDiskPath, subDir, filename) {
    const dirSegments = normalizeSubDirSegments(subDir);
    const safeFilename = sanitizeStorageFilename(filename);
    const relativePath = node_path_1.default.posix.join(...dirSegments, safeFilename);
    const targetDir = resolveStoragePath(node_path_1.default.posix.join(...dirSegments));
    const targetFile = resolveStoragePath(relativePath);
    await (0, promises_1.mkdir)(targetDir, { recursive: true });
    await (0, promises_1.copyFile)(sourceDiskPath, targetFile);
    const info = await (0, promises_1.stat)(targetFile);
    if (info.size <= MAX_MONGO_FILE_BYTES) {
        const buffer = await (0, promises_1.readFile)(targetFile);
        await persistFileToDatabase(relativePath, buffer);
    }
    return { relativePath, fileSize: info.size };
}
/**
 * Reads a file from `STORAGE_ROOT` (hydrating from MongoDB if missing locally).
 */
async function readFileFromStorage(relativePath) {
    const targetFile = await ensureLocalStorageFile(relativePath);
    return (0, promises_1.readFile)(targetFile);
}
/**
 * Deletes a file from `STORAGE_ROOT` and MongoDB if present. Returns true if deleted.
 */
async function deleteFileFromStorage(relativePath) {
    const normalized = normalizeRelativePath(relativePath);
    const targetFile = resolveStoragePath(normalized);
    let deletedLocal = false;
    try {
        await (0, promises_1.unlink)(targetFile);
        deletedLocal = true;
    }
    catch (error) {
        if (!(error instanceof Error &&
            "code" in error &&
            error.code === "ENOENT")) {
            throw error;
        }
    }
    await (0, mongodb_1.connectToDatabase)();
    const dbResult = await StoredFile_1.StoredFileModel.deleteOne({ path: normalized });
    return deletedLocal || (dbResult.deletedCount ?? 0) > 0;
}
/**
 * Recursively removes a subdirectory inside `STORAGE_ROOT` and its DB records.
 */
async function removeStorageDir(relativeDir) {
    const normalizedDir = normalizeRelativePath(relativeDir);
    const targetDir = resolveStoragePath(normalizedDir);
    await (0, promises_1.rm)(targetDir, { recursive: true, force: true });
    await (0, mongodb_1.connectToDatabase)();
    await StoredFile_1.StoredFileModel.deleteMany({
        path: new RegExp(`^${escapeRegExp(normalizedDir)}(?:/|$)`),
    });
}
function toStorageUrl(relativePath) {
    const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
    return `/api/storage/${normalized}`;
}
function fromStorageUrl(urlOrPath) {
    if (!urlOrPath)
        return null;
    if (urlOrPath.startsWith("data:") ||
        urlOrPath.startsWith("blob:") ||
        urlOrPath.startsWith("http://") ||
        urlOrPath.startsWith("https://")) {
        return null;
    }
    const stripped = urlOrPath.replace(/^\/api\/storage\//, "").replace(/^\/+/, "");
    return stripped || null;
}
function getContentType(filePath) {
    const ext = node_path_1.default.extname(filePath).toLowerCase();
    return CONTENT_TYPE_MAP[ext] ?? "application/octet-stream";
}
async function statStorageFile(relativePath) {
    const targetFile = await ensureLocalStorageFile(relativePath);
    const fileStat = await (0, promises_1.stat)(targetFile);
    return { targetFile, fileStat };
}
