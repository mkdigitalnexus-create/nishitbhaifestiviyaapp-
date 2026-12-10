export const REQUIRED_MEDIA_WIDTH = 1080;
export const REQUIRED_MEDIA_HEIGHT = 1080;

export const SUPPORTED_IMAGE_EXTENSIONS = [
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
  ".avif",
  ".bmp",
  ".tif",
  ".tiff",
] as const;

export const SUPPORTED_VIDEO_EXTENSIONS = [
  ".mp4",
  ".mov",
  ".webm",
  ".mkv",
  ".avi",
  ".m4v",
  ".3gp",
  ".mpeg",
  ".mpg",
] as const;

export const IMAGE_ACCEPT_ATTR = `image/*,${SUPPORTED_IMAGE_EXTENSIONS.join(",")}`;
export const VIDEO_ACCEPT_ATTR = `video/*,${SUPPORTED_VIDEO_EXTENSIONS.join(",")}`;

export function isSupportedImageFile(file: {
  name: string;
  type?: string;
}): boolean {
  const mime = (file.type || "").toLowerCase();
  if (mime.startsWith("image/") && !mime.includes("svg")) {
    return true;
  }
  const lowerName = file.name.toLowerCase();
  return SUPPORTED_IMAGE_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
}

export function isSupportedVideoFile(file: {
  name: string;
  type?: string;
}): boolean {
  const mime = (file.type || "").toLowerCase();
  if (mime.startsWith("video/")) {
    return true;
  }
  const lowerName = file.name.toLowerCase();
  return SUPPORTED_VIDEO_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
}

export function isExactRequiredDimensions(
  width?: number | null,
  height?: number | null
): boolean {
  return width === REQUIRED_MEDIA_WIDTH && height === REQUIRED_MEDIA_HEIGHT;
}

export function formatDimensionError(
  label: string,
  width?: number | null,
  height?: number | null
): string {
  const actual =
    width && height ? `${width}×${height} px` : "unknown dimensions";
  return `${label} must be exactly ${REQUIRED_MEDIA_WIDTH}×${REQUIRED_MEDIA_HEIGHT} px (got ${actual}).`;
}
