export const REQUIRED_MEDIA_WIDTH = 1080;
export const REQUIRED_MEDIA_HEIGHT = 1080;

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
