/**
 * Sorts uploaded media items from smallest byte size to largest
 * so lower-size posts/reels are assigned to earlier sequence frames first.
 */
export function sortByFileSizeAsc<T extends { size: number; name: string }>(
  items: readonly T[]
): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort(
      (a, b) =>
        a.item.size - b.item.size ||
        a.item.name.localeCompare(b.item.name) ||
        a.index - b.index
    )
    .map((entry) => entry.item);
}

export interface BatchAssignment<TFile, TFrame> {
  assignmentIndex: number;
  fileIndex: number;
  frameIndex: number | null;
  fileNumber: number;
  frameNumber: number | null;
  isFrameLoop: boolean;
  isFileLoop: boolean;
  file: TFile;
  frame: TFrame | null;
}

/**
 * Maps sorted media files to category frames:
 * - If files >= frames: every file is assigned, looping across frames (`i % frames.length`).
 * - If files < frames: every client frame receives an asset, looping across uploaded files (`i % files.length`).
 */
export function buildBatchAssignments<TFile, TFrame>(
  sortedFiles: readonly TFile[],
  frames: readonly TFrame[]
): BatchAssignment<TFile, TFrame>[] {
  if (sortedFiles.length === 0) return [];

  if (frames.length === 0) {
    return sortedFiles.map((file, i) => ({
      assignmentIndex: i,
      fileIndex: i,
      frameIndex: null,
      fileNumber: i + 1,
      frameNumber: null,
      isFrameLoop: false,
      isFileLoop: false,
      file,
      frame: null,
    }));
  }

  const totalCount = Math.max(sortedFiles.length, frames.length);
  const assignments: BatchAssignment<TFile, TFrame>[] = [];

  for (let i = 0; i < totalCount; i += 1) {
    const fileIndex = i % sortedFiles.length;
    const frameIndex = i % frames.length;
    assignments.push({
      assignmentIndex: i,
      fileIndex,
      frameIndex,
      fileNumber: fileIndex + 1,
      frameNumber: frameIndex + 1,
      isFrameLoop: i >= frames.length,
      isFileLoop: i >= sortedFiles.length,
      file: sortedFiles[fileIndex],
      frame: frames[frameIndex],
    });
  }

  return assignments;
}
