"use client";

import { useRef, useState } from "react";
import {
  AlertTriangle,
  Film,
  Image as ImageIcon,
  Repeat,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatBytes } from "@/lib/zip";
import { assertExactMediaDimensions } from "@/lib/media-client";
import {
  IMAGE_ACCEPT_ATTR,
  isSupportedImageFile,
  isSupportedVideoFile,
  REQUIRED_MEDIA_HEIGHT,
  REQUIRED_MEDIA_WIDTH,
  VIDEO_ACCEPT_ATTR,
} from "@/lib/media-spec";
import { cn } from "@/lib/utils";
import type { BatchMediaType, Category, ClientFrame } from "@/types";

export interface BatchFileItem {
  id: string;
  file: File;
  name: string;
  size: number;
}

export interface BatchMappedEntry {
  assignmentKey: string;
  fileItem: BatchFileItem;
  fileNumber: number;
  frameNumber: number | null;
  isLoop: boolean;
  isFileLoop: boolean;
  targetFrame: ClientFrame | null;
}

export interface BatchUploadCardProps {
  mediaType: BatchMediaType;
  onMediaTypeChange: (mode: BatchMediaType) => void;
  batchDate: string;
  onBatchDateChange: (date: string) => void;
  category: Category;
  onCategoryChange: (category: Category) => void;
  files: BatchFileItem[];
  onAddFiles: (newFiles: File[]) => void;
  onRemoveFile: (id: string) => void;
  onClearFiles: () => void;
  availableFrames: ClientFrame[];
  mappedEntries: BatchMappedEntry[];
  categoryFrameCounts: Record<Category, number>;
}

const CATEGORY_OPTIONS: { value: Category; label: string }[] = [
  { value: "black", label: "Black" },
  { value: "white", label: "White" },
  { value: "politics", label: "Politics" },
  { value: "gujarati", label: "Gujarati" },
];

export function BatchUploadCard({
  mediaType,
  onMediaTypeChange,
  batchDate,
  onBatchDateChange,
  category,
  onCategoryChange,
  files,
  onAddFiles,
  onRemoveFile,
  onClearFiles,
  availableFrames,
  mappedEntries,
  categoryFrameCounts,
}: BatchUploadCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const isPostMode = mediaType === "post";
  const acceptedMime = isPostMode ? IMAGE_ACCEPT_ATTR : VIDEO_ACCEPT_ATTR;
  const acceptedFormatsLabel = isPostMode
    ? "Image (JPG, PNG, WebP, GIF, AVIF)"
    : "Video (MP4, MOV, WebM, MKV)";
  const categoryLabel =
    CATEGORY_OPTIONS.find((item) => item.value === category)?.label ?? category;

  const processIncomingFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const candidates: File[] = [];
    let typeRejectedCount = 0;

    for (const file of Array.from(fileList)) {
      const matches = isPostMode
        ? isSupportedImageFile(file)
        : isSupportedVideoFile(file);
      if (matches) {
        candidates.push(file);
      } else {
        typeRejectedCount += 1;
      }
    }

    if (typeRejectedCount > 0) {
      toast.error(
        `Skipped ${typeRejectedCount} file${typeRejectedCount === 1 ? "" : "s"} — only ${acceptedFormatsLabel} files are accepted in ${isPostMode ? "Posts" : "Reels"} mode.`
      );
    }

    if (candidates.length === 0) return;

    const valid: File[] = [];
    for (const file of candidates) {
      try {
        await assertExactMediaDimensions(file, isPostMode ? "image" : "video");
        valid.push(file);
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : `"${file.name}" must be ${REQUIRED_MEDIA_WIDTH}×${REQUIRED_MEDIA_HEIGHT} px.`
        );
      }
    }

    if (valid.length > 0) {
      onAddFiles(valid);
    }
  };

  return (
    <Card className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs ring-0 lg:col-span-2">
      <CardHeader className="px-0">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base font-semibold text-slate-900">
              Batch Upload & Sequence Mapping
            </CardTitle>
            <p className="mt-0.5 text-xs text-slate-500">
              Queue daily creatives and preview automatic frame looping per category.
            </p>
          </div>

          {/* 21st.dev-style Pill Toggle */}
          <div
            role="group"
            aria-label="Batch media type"
            className="inline-flex w-fit gap-1 rounded-lg bg-slate-100 p-1"
          >
            <button
              type="button"
              aria-pressed={isPostMode}
              onClick={() => onMediaTypeChange("post")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all",
                isPostMode
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <ImageIcon className="size-3.5" aria-hidden="true" />
              <span>Posts (Image)</span>
            </button>
            <button
              type="button"
              aria-pressed={!isPostMode}
              onClick={() => onMediaTypeChange("reel")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all",
                !isPostMode
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              )}
            >
              <Film className="size-3.5" aria-hidden="true" />
              <span>Reels (Video)</span>
            </button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5 px-0">
        {/* Controls Row: Date (w-1/2) & Category Select (w-1/2) */}
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="w-full space-y-1.5 sm:w-1/2">
            <Label
              htmlFor="batch-date"
              className="text-xs font-medium text-slate-700"
            >
              Date
            </Label>
            <Input
              id="batch-date"
              type="date"
              value={batchDate}
              onChange={(event) => onBatchDateChange(event.target.value)}
              className="h-9 w-full rounded-lg border-slate-200/80 bg-white font-mono text-xs tabular-nums text-slate-900"
            />
          </div>

          <div className="w-full space-y-1.5 sm:w-1/2">
            <Label
              htmlFor="batch-category"
              className="text-xs font-medium text-slate-700"
            >
              Category
            </Label>
            <Select
              value={category}
              onValueChange={(value) => {
                if (
                  value === "black" ||
                  value === "white" ||
                  value === "politics" ||
                  value === "gujarati"
                ) {
                  onCategoryChange(value);
                }
              }}
            >
              <SelectTrigger
                id="batch-category"
                className="h-9 w-full rounded-lg border-slate-200/80 bg-white text-sm text-slate-900"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl border border-slate-200/80 bg-white shadow-md">
                {CATEGORY_OPTIONS.map((option) => (
                  <SelectItem
                    key={option.value}
                    value={option.value}
                    className="rounded-lg text-sm"
                  >
                    <span>{option.label}</span>
                    <span className="ml-auto pl-3 font-mono text-xs tabular-nums text-slate-500">
                      ({categoryFrameCounts[option.value]}{" "}
                      {categoryFrameCounts[option.value] === 1
                        ? "frame"
                        : "frames"}
                      )
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Multi-file Drag & Drop Zone */}
        <div>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={acceptedMime}
            className="sr-only"
            aria-label={`Upload multiple ${acceptedFormatsLabel} files`}
            onChange={(event) => {
              void processIncomingFiles(event.target.files);
              event.target.value = "";
            }}
          />

          <div
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                inputRef.current?.click();
              }
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setIsDragging(false);
              void processIncomingFiles(event.dataTransfer.files);
            }}
            className={cn(
              "group flex min-h-[160px] w-full cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/50 p-6 text-center transition-colors hover:border-indigo-400 hover:bg-indigo-50/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40",
              isDragging && "border-indigo-500 bg-indigo-50/40"
            )}
          >
            <div className="flex size-10 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 shadow-xs transition-colors group-hover:border-indigo-200 group-hover:text-indigo-600">
              <UploadCloud className="size-5" aria-hidden="true" />
            </div>
            <p className="mt-3 text-sm font-medium text-slate-900">
              Drop multiple{" "}
              <span className="font-mono">
                {isPostMode ? "JPG / PNG / WebP" : "MP4 / MOV / WebM"}
              </span>{" "}
              files here, or click to select
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {isPostMode
                ? `Posts support PNG, JPG, JPEG, WebP, GIF, AVIF (exact ${REQUIRED_MEDIA_WIDTH}×${REQUIRED_MEDIA_HEIGHT} px). If fewer files than clients are uploaded, files loop automatically across all remaining clients.`
                : `Reels support MP4, MOV, WebM, MKV (exact ${REQUIRED_MEDIA_WIDTH}×${REQUIRED_MEDIA_HEIGHT} px). If fewer videos than clients are uploaded, videos loop automatically across all remaining clients.`}
            </p>
          </div>
        </div>

        {/* Live Sequence Mapping Preview */}
        <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-800">
                Live Sequence Mapping
              </span>
              <Badge
                variant="outline"
                className="rounded-md border-indigo-200 bg-indigo-50/70 text-[11px] font-medium text-indigo-700"
              >
                Smallest → Largest Size
              </Badge>
              <Badge
                variant="outline"
                className="rounded-md border-slate-200/80 bg-white font-mono text-[11px] tabular-nums text-slate-700"
              >
                {files.length} {files.length === 1 ? "file" : "files"}
                {mappedEntries.length > files.length
                  ? ` → ${mappedEntries.length} outputs`
                  : ""}
              </Badge>
              {availableFrames.length === 0 ? (
                <Badge
                  variant="outline"
                  className="gap-1 rounded-md border-amber-300 bg-amber-50 text-[11px] font-medium text-amber-800"
                >
                  <AlertTriangle className="size-3" aria-hidden="true" />
                  <span>
                    Warning: {categoryLabel} has 0{" "}
                    {isPostMode ? "Post" : "Reel"} frames
                  </span>
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="rounded-md border-emerald-200 bg-emerald-50 font-mono text-[11px] tabular-nums text-emerald-700"
                >
                  {availableFrames.length}{" "}
                  {availableFrames.length === 1 ? "frame" : "frames"} active in{" "}
                  {categoryLabel}
                </Badge>
              )}
            </div>

            {files.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={onClearFiles}
                className="h-7 rounded-md text-xs text-slate-500 hover:bg-rose-50 hover:text-rose-600"
              >
                <Trash2 className="size-3" aria-hidden="true" />
                <span>Clear all</span>
              </Button>
            )}
          </div>

          {mappedEntries.length === 0 ? (
            <p className="py-2 text-xs text-slate-500">
              Upload files above to inspect the live{" "}
              <span className="font-mono text-slate-700">
                File → Frame # (Loop)
              </span>{" "}
              sequence mapping.
            </p>
          ) : (
            <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1.5">
              {mappedEntries.map((entry) => (
                <div
                  key={entry.assignmentKey}
                  className={cn(
                    "relative flex w-56 shrink-0 flex-col justify-between gap-2 rounded-lg border bg-white p-3 shadow-xs",
                    entry.targetFrame
                      ? entry.isLoop
                        ? "border-indigo-200/90"
                        : "border-slate-200/80"
                      : "border-amber-300/90 bg-amber-50/30"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 font-mono text-xs font-semibold tabular-nums text-slate-900">
                        <span>File {entry.fileNumber}</span>
                        <span className="text-slate-400">→</span>
                        {entry.frameNumber !== null ? (
                          <span
                            className={cn(
                              entry.isLoop
                                ? "text-indigo-600"
                                : "text-slate-900"
                            )}
                          >
                            Frame #{entry.frameNumber}
                          </span>
                        ) : (
                          <span className="text-amber-700">Unmapped</span>
                        )}
                      </div>
                      {entry.isLoop && (
                        <span className="mt-1 inline-flex items-center gap-1 rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-indigo-700">
                          <Repeat className="size-2.5" aria-hidden="true" />
                          {entry.isFileLoop
                            ? `Reuse File #${entry.fileNumber}`
                            : "Loop"}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveFile(entry.fileItem.id)}
                      aria-label={`Remove ${entry.fileItem.name}`}
                      className="inline-flex size-5 shrink-0 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                    >
                      <X className="size-3" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="space-y-0.5 border-t border-slate-100 pt-2">
                    <p className="truncate font-mono text-[11px] text-slate-700">
                      {entry.fileItem.name}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {entry.targetFrame ? (
                        <>
                          <span className="font-mono tabular-nums text-slate-700">
                            {entry.targetFrame.separateId}
                          </span>{" "}
                          · {entry.targetFrame.companyName}
                        </>
                      ) : (
                        <span className="text-amber-700">
                          No frame in {categoryLabel}
                        </span>
                      )}
                    </p>
                    <p className="font-mono text-[10px] font-semibold tabular-nums text-slate-600">
                      Size: {formatBytes(entry.fileItem.size)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
