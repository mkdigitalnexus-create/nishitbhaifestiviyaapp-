"use client";

import { useRef, useState } from "react";
import {
  Film,
  Image as ImageIcon,
  Loader2,
  MessageSquarePlus,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { resolveStorageSrc } from "@/lib/media";
import { formatBytes } from "@/lib/zip";
import { cn } from "@/lib/utils";
import type { StoryItem, StoryOption } from "@/types";

export interface StoryComposerCardProps {
  stories: StoryItem[];
  onAddStory: (story: StoryItem) => void;
  onDeleteStory?: (id: string) => Promise<void> | void;
}

const STORY_OPTIONS: StoryOption[] = [
  "All",
  "Last 7 Days",
  "Questions",
  "BirthDay",
  "Poll",
];

function isVideoMedia(url: string): boolean {
  return /\.(mp4|webm|mov)(\?|$)/i.test(url);
}

export function StoryComposerCard({
  stories,
  onAddStory,
  onDeleteStory,
}: StoryComposerCardProps) {
  const [selectedOption, setSelectedOption] = useState<StoryOption>("All");
  const [storyText, setStoryText] = useState("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaFileName, setMediaFileName] = useState<string | null>(null);
  const [mediaFileSize, setMediaFileSize] = useState<number | null>(null);
  const [mediaKind, setMediaKind] = useState<"image" | "video" | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleMediaFile = (file: File | undefined) => {
    if (!file) return;
    const isImage = file.type.startsWith("image/");
    const isVideo = file.type.startsWith("video/");
    if (!isImage && !isVideo) {
      toast.error("Please select an image or video file.");
      return;
    }

    if (mediaUrl.startsWith("blob:")) {
      URL.revokeObjectURL(mediaUrl);
    }

    const objectUrl = URL.createObjectURL(file);
    setMediaUrl(objectUrl);
    setMediaFile(file);
    setMediaFileName(file.name);
    setMediaFileSize(file.size);
    setMediaKind(isVideo ? "video" : "image");
  };

  const handleClearMedia = () => {
    if (mediaUrl.startsWith("blob:")) {
      URL.revokeObjectURL(mediaUrl);
    }
    setMediaUrl("");
    setMediaFile(null);
    setMediaFileName(null);
    setMediaFileSize(null);
    setMediaKind(null);
  };

  const handleSaveStory = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;

    const trimmedText = storyText.trim();
    if (!trimmedText) {
      toast.error("Please enter Story Text before saving.");
      return;
    }

    setIsSaving(true);
    try {
      const formData = new FormData();
      formData.append("option", selectedOption);
      formData.append("storyText", trimmedText);
      if (mediaFile) {
        formData.append("media", mediaFile);
      }

      const response = await fetch("/api/stories", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json()) as {
        story?: StoryItem;
        error?: string;
      };

      if (!response.ok || !payload.story) {
        throw new Error(payload.error || "Failed to save story.");
      }

      onAddStory(payload.story);
      toast.success(`Saved ${payload.story.option} story.`);

      if (mediaUrl.startsWith("blob:")) {
        URL.revokeObjectURL(mediaUrl);
      }
      setStoryText("");
      setMediaUrl("");
      setMediaFile(null);
      setMediaFileName(null);
      setMediaFileSize(null);
      setMediaKind(null);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to save story."
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs ring-0">
      <CardHeader className="px-0">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base font-semibold text-slate-900">
              Story Composer
            </CardTitle>
            <p className="mt-0.5 text-xs text-slate-500">
              Prepare daily status stories, interactive prompts, and campaign polls.
            </p>
          </div>
          <Badge
            variant="outline"
            className="w-fit rounded-md border-slate-200/80 bg-slate-50 font-mono text-[11px] tabular-nums text-slate-700"
          >
            {stories.length} {stories.length === 1 ? "story" : "stories"}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-6 px-0">
        <form onSubmit={handleSaveStory} className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Left column: Story Option pills + Media File dropzone */}
          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="text-xs font-medium text-slate-700">
                Story Option
              </Label>
              <div
                role="group"
                aria-label="Story option"
                className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1"
              >
                {STORY_OPTIONS.map((option) => {
                  const isActive = selectedOption === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setSelectedOption(option)}
                      className={cn(
                        "rounded-md px-3 py-1.5 text-xs font-medium transition-all",
                        isActive
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      )}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-medium text-slate-700">
                Media File (Image or Video)
              </Label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*"
                className="sr-only"
                aria-label="Upload story media file"
                onChange={(event) => {
                  handleMediaFile(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />

              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    fileInputRef.current?.click();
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
                  handleMediaFile(event.dataTransfer.files?.[0]);
                }}
                className={cn(
                  "group flex min-h-[120px] w-full cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/50 p-4 text-center transition-colors hover:border-indigo-400 hover:bg-indigo-50/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40",
                  isDragging && "border-indigo-500 bg-indigo-50/40"
                )}
              >
                {mediaFileName ? (
                  <div className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200/80 bg-white px-3 py-2.5 text-left shadow-xs">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200/80 bg-slate-50 text-slate-600">
                        {mediaKind === "image" && mediaUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={mediaUrl}
                            alt={mediaFileName}
                            className="size-full object-cover"
                          />
                        ) : mediaKind === "video" ? (
                          <Film className="size-4" aria-hidden="true" />
                        ) : (
                          <ImageIcon className="size-4" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-mono text-xs font-medium text-slate-900">
                          {mediaFileName}
                        </p>
                        {mediaFileSize !== null && (
                          <p className="font-mono text-[11px] tabular-nums text-slate-500">
                            {formatBytes(mediaFileSize)}
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        handleClearMedia();
                      }}
                      aria-label="Remove story media"
                      className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="flex size-9 items-center justify-center rounded-lg border border-slate-200/80 bg-white text-slate-600 shadow-xs transition-colors group-hover:text-indigo-600">
                      <UploadCloud className="size-4" aria-hidden="true" />
                    </div>
                    <p className="text-xs font-medium text-slate-800">
                      Drop image/video or click to attach
                    </p>
                    <p className="text-[11px] text-slate-500">
                      PNG, JPG, WebP, or MP4 story creative
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right column: Story Text textarea + Save Story button */}
          <div className="flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <Label
                htmlFor="story-text-input"
                className="text-xs font-medium text-slate-700"
              >
                Story Text
              </Label>
              <Textarea
                id="story-text-input"
                value={storyText}
                onChange={(event) => setStoryText(event.target.value)}
                placeholder="Write caption, question prompt, birthday wish, or poll copy..."
                className="min-h-[120px] rounded-lg border-slate-200/80 bg-white text-sm text-slate-900 placeholder:text-slate-400"
              />
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                disabled={isSaving}
                className="h-10 rounded-lg bg-slate-900 px-6 text-sm font-medium text-white shadow-xs hover:bg-slate-800"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <MessageSquarePlus className="size-4" aria-hidden="true" />
                    <span>Save Story</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        </form>

        {/* Compact list of recently added stories */}
        <div className="space-y-3 border-t border-slate-200/80 pt-5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Recent Stories
            </h3>
            <span className="font-mono text-[11px] tabular-nums text-slate-500">
              Showing {stories.length}
            </span>
          </div>

          {stories.length === 0 ? (
            <p className="rounded-xl border border-slate-200/80 bg-slate-50/60 px-4 py-3 text-xs text-slate-500">
              No stories saved yet. Compose one above to see it here.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200/80 overflow-hidden rounded-xl border border-slate-200/80 bg-white">
              {stories.map((story) => (
                <li
                  key={story.id}
                  className="flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-slate-50/70"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {story.mediaUrl ? (
                      isVideoMedia(story.mediaUrl) ? (
                        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-100 text-slate-600">
                          <Film className="size-4" aria-hidden="true" />
                        </div>
                      ) : (
                        <div className="bg-checkerboard flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200/80">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={resolveStorageSrc(story.mediaUrl)}
                            alt={story.option}
                            className="size-full object-cover"
                          />
                        </div>
                      )
                    ) : (
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-50 text-slate-400">
                        <ImageIcon className="size-4" aria-hidden="true" />
                      </div>
                    )}

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="outline"
                          className="h-5 rounded-md border-slate-200/80 bg-slate-50 px-2 text-[11px] font-medium text-slate-700"
                        >
                          {story.option}
                        </Badge>
                        <span className="font-mono text-[11px] tabular-nums text-slate-400">
                          {story.createdAt.slice(0, 10)}
                        </span>
                      </div>
                      <p className="truncate text-sm text-slate-800">
                        {story.storyText}
                      </p>
                    </div>
                  </div>

                  {onDeleteStory && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => onDeleteStory(story.id)}
                      aria-label="Delete story"
                      className="h-8 w-8 shrink-0 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
