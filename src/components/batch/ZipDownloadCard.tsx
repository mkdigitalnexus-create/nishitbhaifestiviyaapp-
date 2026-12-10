"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileArchive,
  Loader2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import type { BatchMappedEntry } from "@/components/batch/BatchUploadCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { formatBytes } from "@/lib/zip";
import type { BatchMediaType, Category } from "@/types";

export interface ZipDownloadCardProps {
  mediaType: BatchMediaType;
  category: Category;
  batchDate: string;
  mappedEntries: BatchMappedEntry[];
  availableFrameCount: number;
  onBatchComplete?: () => void;
}

type ProcessingPhase = "idle" | "processing" | "complete" | "failed";

interface JobState {
  signature: string;
  jobId: string | null;
  phase: ProcessingPhase;
  progress: number;
  statusText: string;
  zipFilename: string | null;
}

interface BatchStatusResponse {
  jobId: string;
  status: "processing" | "completed" | "failed";
  processedCount: number;
  totalCount: number;
  zipName: string;
  errorMessage?: string;
}

function sanitizeZipFilename(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/\.zip$/i, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${cleaned || "frameflow-batch"}.zip`;
}

function triggerZipDownload(jobId: string, filename: string) {
  const anchor = document.createElement("a");
  anchor.href = `/api/batch/download/${jobId}`;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export function ZipDownloadCard({
  mediaType,
  category,
  batchDate,
  mappedEntries,
  availableFrameCount,
  onBatchComplete,
}: ZipDownloadCardProps) {
  const [zipName, setZipName] = useState("black-campaign-batch");
  const [job, setJob] = useState<JobState | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const batchSignature = useMemo(
    () =>
      `${mediaType}:${category}:${batchDate}:${mappedEntries
        .map(
          (entry) =>
            `${entry.fileItem.id}:${entry.targetFrame?.separateId ?? "none"}`
        )
        .join(",")}`,
    [mediaType, category, batchDate, mappedEntries]
  );

  const stopPolling = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopPolling();
    };
  }, [batchSignature]);

  const activeJob = job && job.signature === batchSignature ? job : null;
  const phase: ProcessingPhase = activeJob?.phase ?? "idle";
  const progress = activeJob?.progress ?? 0;
  const statusText = activeJob?.statusText ?? "Ready to process batch";
  const completedJobId = phase === "complete" ? activeJob?.jobId ?? null : null;
  const completedZipFilename =
    activeJob?.zipFilename ?? sanitizeZipFilename(zipName);

  const uniqueFiles = useMemo(() => {
    const seen = new Map<string, BatchMappedEntry["fileItem"]>();
    for (const entry of mappedEntries) {
      if (!seen.has(entry.fileItem.id)) {
        seen.set(entry.fileItem.id, entry.fileItem);
      }
    }
    return Array.from(seen.values());
  }, [mappedEntries]);

  const totalRawBytes = useMemo(
    () => uniqueFiles.reduce((sum, item) => sum + item.size, 0),
    [uniqueFiles]
  );

  const resolvedZipFilename = sanitizeZipFilename(zipName);
  const mediaLabel = mediaType === "post" ? "Post" : "Reel";
  const canProcess =
    mappedEntries.length > 0 &&
    availableFrameCount > 0 &&
    zipName.trim().length > 0 &&
    phase !== "processing";

  const handleGenerateAndProcess = async () => {
    if (mappedEntries.length === 0) {
      toast.error("Upload at least one file before processing.");
      return;
    }
    if (availableFrameCount === 0) {
      toast.error(`Cannot process: ${category} has 0 matching frames.`);
      return;
    }
    if (!zipName.trim()) {
      toast.error("Please enter a Zip Name.");
      return;
    }

    stopPolling();

    const runSignature = batchSignature;
    const totalOutputs = mappedEntries.length;
    const uploadCount = uniqueFiles.length;

    setJob({
      signature: runSignature,
      jobId: null,
      phase: "processing",
      progress: 0,
      statusText: `Uploading ${uploadCount} ${mediaLabel.toLowerCase()}${uploadCount === 1 ? "" : "s"} for ${totalOutputs} output${totalOutputs === 1 ? "" : "s"}...`,
      zipFilename: resolvedZipFilename,
    });

    try {
      const formData = new FormData();
      formData.append("mediaType", mediaType);
      formData.append("category", category);
      formData.append("date", batchDate);
      formData.append("zipName", resolvedZipFilename.replace(/\.zip$/i, ""));
      for (const fileItem of uniqueFiles) {
        formData.append("files", fileItem.file);
      }

      const startResponse = await fetch("/api/batch/process", {
        method: "POST",
        body: formData,
      });

      const startPayload = (await startResponse.json()) as {
        jobId?: string;
        error?: string;
      };

      if (!startResponse.ok || !startPayload.jobId) {
        throw new Error(
          startPayload.error || "Failed to start batch processing."
        );
      }

      const jobId = startPayload.jobId;

      setJob({
        signature: runSignature,
        jobId,
        phase: "processing",
        progress: 0,
        statusText: `Overlaying ${mediaLabel} 0 of ${totalOutputs}...`,
        zipFilename: resolvedZipFilename,
      });

      const pollStatus = async () => {
        try {
          const statusRes = await fetch(`/api/batch/status/${jobId}`, {
            cache: "no-store",
          });
          if (!statusRes.ok) {
            throw new Error("Failed to check batch status.");
          }
          const statusData = (await statusRes.json()) as BatchStatusResponse;
          const pct =
            statusData.totalCount > 0
              ? Math.min(
                  100,
                  Math.round(
                    (statusData.processedCount / statusData.totalCount) * 100
                  )
                )
              : 0;
          const finalFilename = sanitizeZipFilename(statusData.zipName);

          if (statusData.status === "completed") {
            stopPolling();
            setJob({
              signature: runSignature,
              jobId,
              phase: "complete",
              progress: 100,
              statusText: `Completed ${statusData.totalCount} of ${statusData.totalCount} ${mediaLabel.toLowerCase()}s`,
              zipFilename: finalFilename,
            });
            toast.success(`Batch ready: ${finalFilename} — click Download ZIP when ready.`);
            onBatchComplete?.();
          } else if (statusData.status === "failed") {
            stopPolling();
            const message = statusData.errorMessage || "Batch processing failed.";
            setJob({
              signature: runSignature,
              jobId,
              phase: "failed",
              progress: pct,
              statusText: message,
              zipFilename: finalFilename,
            });
            toast.error(message);
          } else {
            setJob({
              signature: runSignature,
              jobId,
              phase: "processing",
              progress: pct,
              statusText: `Overlaying ${mediaLabel} ${statusData.processedCount} of ${statusData.totalCount}...`,
              zipFilename: finalFilename,
            });
          }
        } catch (pollError) {
          stopPolling();
          const message =
            pollError instanceof Error
              ? pollError.message
              : "Lost connection while polling job status.";
          setJob({
            signature: runSignature,
            jobId,
            phase: "failed",
            progress: 0,
            statusText: message,
            zipFilename: resolvedZipFilename,
          });
          toast.error(message);
        }
      };

      await pollStatus();
      pollTimerRef.current = window.setInterval(() => {
        void pollStatus();
      }, 1500);
    } catch (error) {
      stopPolling();
      const message =
        error instanceof Error
          ? error.message
          : "Failed to start batch processing.";
      setJob({
        signature: runSignature,
        jobId: null,
        phase: "failed",
        progress: 0,
        statusText: message,
        zipFilename: resolvedZipFilename,
      });
      toast.error(message);
    }
  };

  const handleDownloadZip = () => {
    if (!completedJobId || phase !== "complete") return;
    triggerZipDownload(completedJobId, completedZipFilename);
    toast.success(`Downloading ${completedZipFilename}`);
  };

  const assignedCustomers = useMemo(() => {
    const seen = new Map<string, { id: string; separateId: string; companyName: string; count: number }>();
    for (const entry of mappedEntries) {
      const target = entry.targetFrame;
      if (!target) continue;
      const existing = seen.get(target.id);
      if (existing) {
        existing.count += 1;
      } else {
        seen.set(target.id, {
          id: target.id,
          separateId: target.separateId,
          companyName: target.companyName,
          count: 1,
        });
      }
    }
    return Array.from(seen.values());
  }, [mappedEntries]);

  return (
    <Card className="flex flex-col justify-between rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs ring-0 lg:col-span-1">
      <div className="space-y-5">
        <CardHeader className="px-0">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base font-semibold text-slate-900">
              Batch Export & ZIP
            </CardTitle>
            <Badge
              variant="outline"
              className="rounded-md border-slate-200/80 bg-slate-50 font-mono text-[11px] tabular-nums text-slate-700"
            >
              {mappedEntries.length} queued
            </Badge>
          </div>
          <p className="text-xs text-slate-500">
            Composite overlays on the server and stream the finished ZIP archive.
          </p>
        </CardHeader>

        <CardContent className="space-y-4 px-0">
          <div className="space-y-1.5">
            <Label
              htmlFor="batch-zip-name"
              className="text-xs font-medium text-slate-700"
            >
              Zip Name
            </Label>
            <div className="flex h-9 items-center overflow-hidden rounded-lg border border-slate-200/80 bg-white focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
              <Input
                id="batch-zip-name"
                value={zipName}
                onChange={(event) => setZipName(event.target.value)}
                placeholder="black-campaign-batch"
                disabled={phase === "processing"}
                className="h-full rounded-none border-0 bg-transparent font-mono text-xs text-slate-900 placeholder:text-slate-400 focus-visible:ring-0"
              />
              <span className="flex h-full shrink-0 items-center border-l border-slate-200/80 bg-slate-50 px-2.5 font-mono text-xs text-slate-500">
                .zip
              </span>
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Mode</span>
              <span className="font-mono font-medium text-slate-900">
                {mediaType === "post" ? "Posts (Images)" : "Reels (Videos)"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Category</span>
              <span className="font-medium capitalize text-slate-900">
                {category}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Source Payload</span>
              <span className="font-mono tabular-nums text-slate-900">
                {formatBytes(totalRawBytes)}
              </span>
            </div>
          </div>

          {/* Live Processing Progress */}
          <div className="space-y-2 rounded-xl border border-slate-200/80 bg-white p-3.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex min-w-0 items-center gap-1.5 font-medium text-slate-700">
                {phase === "processing" && (
                  <Loader2
                    className="size-3.5 shrink-0 animate-spin text-indigo-600"
                    aria-hidden="true"
                  />
                )}
                {phase === "complete" && (
                  <CheckCircle2
                    className="size-3.5 shrink-0 text-emerald-600"
                    aria-hidden="true"
                  />
                )}
                {phase === "failed" && (
                  <AlertCircle
                    className="size-3.5 shrink-0 text-rose-600"
                    aria-hidden="true"
                  />
                )}
                {phase === "idle" && (
                  <FileArchive
                    className="size-3.5 shrink-0 text-slate-400"
                    aria-hidden="true"
                  />
                )}
                <span className="truncate">{statusText}</span>
              </span>
              <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                {progress}%
              </span>
            </div>

            <Progress value={progress} className="w-full" />
          </div>
        </CardContent>
      </div>

      <CardFooter className="flex flex-col gap-2.5 border-t border-slate-200/80 px-0 pt-4">
        <Button
          type="button"
          onClick={handleGenerateAndProcess}
          disabled={!canProcess}
          className="h-10 w-full rounded-lg bg-slate-900 text-sm font-medium text-white shadow-xs hover:bg-slate-800"
        >
          {phase === "processing" ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              <span>Processing Batch...</span>
            </>
          ) : (
            <>
              <Sparkles className="size-4" aria-hidden="true" />
              <span>Generate &amp; Process Batch</span>
            </>
          )}
        </Button>

        <Button
          type="button"
          onClick={handleDownloadZip}
          disabled={phase !== "complete" || !completedJobId}
          className="h-10 w-full rounded-lg bg-emerald-600 text-xs font-medium text-white shadow-xs hover:bg-emerald-700 disabled:bg-emerald-600/40 disabled:text-white/80"
        >
          <Download className="size-4" aria-hidden="true" />
          <span className="truncate">
            Download ZIP
            {phase === "complete"
              ? ` (${completedZipFilename} · ${formatBytes(totalRawBytes)})`
              : ""}
          </span>
        </Button>

        {phase === "complete" && assignedCustomers.length > 0 && (
          <div className="w-full space-y-1.5 rounded-lg border border-slate-200/80 bg-slate-50/70 p-2.5">
            <p className="text-[11px] font-semibold text-slate-700">
              Customer-Only Downloads
            </p>
            <div className="max-h-28 space-y-1 overflow-y-auto">
              {assignedCustomers.map((customer) => (
                <div
                  key={customer.id}
                  className="flex items-center justify-between gap-2 text-[11px]"
                >
                  <span className="truncate text-slate-700">
                    <span className="font-mono font-semibold text-slate-900">
                      {customer.separateId}
                    </span>{" "}
                    · {customer.companyName} ({customer.count})
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <a
                      href={`/portal/${customer.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-indigo-600 hover:underline"
                    >
                      Portal
                    </a>
                    <span className="text-slate-300">·</span>
                    <a
                      href={`/api/clients/${customer.id}/assets/download`}
                      download
                      className="font-medium text-emerald-700 hover:underline"
                    >
                      ZIP
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardFooter>
    </Card>
  );
}
