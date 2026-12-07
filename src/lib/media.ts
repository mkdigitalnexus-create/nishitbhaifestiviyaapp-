/**
 * Normalizes a stored frame or story media path to `/api/storage/...`
 * while passing through already-prefixed, data:, blob:, or http(s) URLs.
 */
export function resolveStorageSrc(urlOrPath?: string | null): string {
  if (!urlOrPath) return "";
  if (
    urlOrPath.startsWith("/api/storage/") ||
    urlOrPath.startsWith("data:") ||
    urlOrPath.startsWith("blob:") ||
    urlOrPath.startsWith("http://") ||
    urlOrPath.startsWith("https://")
  ) {
    return urlOrPath;
  }
  return `/api/storage/${urlOrPath.replace(/^\/+/, "")}`;
}
