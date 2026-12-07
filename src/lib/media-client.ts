import {
  formatDimensionError,
  isExactRequiredDimensions,
} from "@/lib/media-spec";

export async function readImageFileDimensions(
  file: File
): Promise<{ width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<{ width: number; height: number }>(
      (resolve, reject) => {
        const img = new window.Image();
        img.onload = () => {
          resolve({ width: img.naturalWidth, height: img.naturalHeight });
        };
        img.onerror = () => {
          reject(new Error(`Unable to read image dimensions for "${file.name}".`));
        };
        img.src = url;
      }
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function readVideoFileDimensions(
  file: File
): Promise<{ width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    return await new Promise<{ width: number; height: number }>(
      (resolve, reject) => {
        const video = document.createElement("video");
        video.preload = "metadata";
        video.muted = true;
        video.onloadedmetadata = () => {
          resolve({ width: video.videoWidth, height: video.videoHeight });
        };
        video.onerror = () => {
          reject(new Error(`Unable to read video dimensions for "${file.name}".`));
        };
        video.src = url;
      }
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function assertExactMediaDimensions(
  file: File,
  kind: "image" | "video"
): Promise<void> {
  const { width, height } =
    kind === "image"
      ? await readImageFileDimensions(file)
      : await readVideoFileDimensions(file);

  if (!isExactRequiredDimensions(width, height)) {
    throw new Error(formatDimensionError(`"${file.name}"`, width, height));
  }
}
