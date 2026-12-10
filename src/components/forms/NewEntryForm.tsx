"use client";

import { useMemo, useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { assertExactMediaDimensions } from "@/lib/media-client";
import { IMAGE_ACCEPT_ATTR, isSupportedImageFile } from "@/lib/media-spec";
import { cn } from "@/lib/utils";
import type { Category, ClientFrame } from "@/types";

export interface NewEntryFormProps {
  existingClients: ClientFrame[];
  onAddClient: (client: ClientFrame) => void;
}

type FrameTab = "post" | "reel";

const CATEGORY_OPTIONS: { value: Category; label: string; prefix: string }[] = [
  { value: "black", label: "Black", prefix: "BLK" },
  { value: "white", label: "White", prefix: "WHT" },
  { value: "politics", label: "Politics", prefix: "POL" },
  { value: "gujarati", label: "Gujarati", prefix: "GUJ" },
];

function extractTrailingNumber(value: string): number {
  const match = value.match(/(\d+)$/);
  return match ? Number.parseInt(match[1], 10) : 0;
}

function getNextGlobalId(clients: ClientFrame[]): string {
  const maxNum = clients.reduce(
    (max, client) => Math.max(max, extractTrailingNumber(client.globalId)),
    0
  );
  return `FF-${String(maxNum + 1).padStart(3, "0")}`;
}

function getNextSeparateId(clients: ClientFrame[], category: Category): string {
  const prefix =
    CATEGORY_OPTIONS.find((item) => item.value === category)?.prefix ?? "FRM";
  const maxNum = clients
    .filter((client) => client.category === category)
    .reduce(
      (max, client) => Math.max(max, extractTrailingNumber(client.separateId)),
      0
    );
  return `${prefix}-${String(maxNum + 1).padStart(2, "0")}`;
}

function formatIndianWhatsapp(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const localTen = digits.length > 10 && digits.startsWith("91")
    ? digits.slice(2, 12)
    : digits.slice(0, 10);
  if (localTen.length === 10) {
    return `+91 ${localTen.slice(0, 5)} ${localTen.slice(5)}`;
  }
  return `+91 ${localTen}`;
}

interface FrameDropzoneProps {
  slot: FrameTab;
  title: string;
  aspectHint: string;
  previewUrl: string | null;
  fileName: string | null;
  onSelectFile: (slot: FrameTab, file: File) => void;
  onClear: (slot: FrameTab) => void;
}

function FrameDropzone({
  slot,
  title,
  aspectHint,
  previewUrl,
  fileName,
  onSelectFile,
  onClear,
}: FrameDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (!isSupportedImageFile(file)) {
      toast.error("Please upload an image file (PNG, JPG, JPEG, WebP, GIF, AVIF).");
      return;
    }
    try {
      await assertExactMediaDimensions(file, "image");
      onSelectFile(slot, file);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Frame must be exactly 1080×1080 px."
      );
    }
  };

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_ACCEPT_ATTR}
        className="sr-only"
        aria-label={title}
        onChange={(event) => {
          void handleFile(event.target.files?.[0]);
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
          void handleFile(event.dataTransfer.files?.[0]);
        }}
        className={cn(
          "bg-checkerboard group relative flex h-56 w-full cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-300 p-4 text-center transition-colors hover:border-indigo-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40",
          isDragging && "border-indigo-500 bg-indigo-50/40"
        )}
      >
        {previewUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt={`${title} preview`}
              className="max-h-full max-w-full object-contain drop-shadow-xs"
            />
            <div className="absolute inset-x-2 bottom-2 flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white/95 px-2.5 py-1.5 shadow-xs backdrop-blur-xs">
              <span className="truncate font-mono text-[11px] text-slate-700">
                {fileName ?? `${slot}-frame.png`}
              </span>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onClear(slot);
                }}
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600"
                aria-label={`Remove ${title}`}
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center gap-2 rounded-xl bg-white/90 px-4 py-3 shadow-xs ring-1 ring-slate-200/70 backdrop-blur-xs">
            <div className="flex size-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600 transition-colors group-hover:bg-indigo-50 group-hover:text-indigo-600">
              {isDragging ? (
                <UploadCloud className="size-4" aria-hidden="true" />
              ) : (
                <ImagePlus className="size-4" aria-hidden="true" />
              )}
            </div>
            <div>
              <p className="text-xs font-medium text-slate-800">
                Drop PNG or click to browse
              </p>
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                {aspectHint}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function NewEntryForm({
  existingClients,
  onAddClient,
}: NewEntryFormProps) {
  const [companyName, setCompanyName] = useState("");
  const [personName, setPersonName] = useState("");
  const [whatsappInput, setWhatsappInput] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [category, setCategory] = useState<Category>("black");
  const [activeTab, setActiveTab] = useState<FrameTab>("post");

  const [postFrameUrl, setPostFrameUrl] = useState<string | null>(null);
  const [postFile, setPostFile] = useState<File | null>(null);
  const [postFileName, setPostFileName] = useState<string | null>(null);
  const [reelFrameUrl, setReelFrameUrl] = useState<string | null>(null);
  const [reelFile, setReelFile] = useState<File | null>(null);
  const [reelFileName, setReelFileName] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const nextGlobalId = useMemo(
    () => getNextGlobalId(existingClients),
    [existingClients]
  );
  const nextSeparateId = useMemo(
    () => getNextSeparateId(existingClients, category),
    [existingClients, category]
  );

  const handleSelectFrameFile = (slot: FrameTab, file: File) => {
    const objectUrl = URL.createObjectURL(file);
    if (slot === "post") {
      if (postFrameUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(postFrameUrl);
      }
      setPostFrameUrl(objectUrl);
      setPostFile(file);
      setPostFileName(file.name);
      return;
    }

    if (reelFrameUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(reelFrameUrl);
    }
    setReelFrameUrl(objectUrl);
    setReelFile(file);
    setReelFileName(file.name);
  };

  const handleClearFrame = (slot: FrameTab) => {
    if (slot === "post") {
      if (postFrameUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(postFrameUrl);
      }
      setPostFrameUrl(null);
      setPostFile(null);
      setPostFileName(null);
      return;
    }

    if (reelFrameUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(reelFrameUrl);
    }
    setReelFrameUrl(null);
    setReelFile(null);
    setReelFileName(null);
  };

  const resetForm = () => {
    if (postFrameUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(postFrameUrl);
    }
    if (reelFrameUrl?.startsWith("blob:")) {
      URL.revokeObjectURL(reelFrameUrl);
    }
    setCompanyName("");
    setPersonName("");
    setWhatsappInput("");
    setStartDate("");
    setEndDate("");
    setCategory("black");
    setActiveTab("post");
    setPostFrameUrl(null);
    setPostFile(null);
    setPostFileName(null);
    setReelFrameUrl(null);
    setReelFile(null);
    setReelFileName(null);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmedCompany = companyName.trim();
    const trimmedPerson = personName.trim();
    const digits = whatsappInput.replace(/\D/g, "");
    const localDigits =
      digits.length > 10 && digits.startsWith("91") ? digits.slice(2) : digits;

    if (!trimmedCompany) {
      toast.error("Company Name is required.");
      return;
    }
    if (!trimmedPerson) {
      toast.error("Person Name is required.");
      return;
    }
    if (localDigits.length !== 10) {
      toast.error("Enter a valid 10-digit WhatsApp number.");
      return;
    }
    if (!startDate || !endDate) {
      toast.error("Both Start Date and End Date are required.");
      return;
    }
    if (endDate < startDate) {
      toast.error("End Date cannot be earlier than Start Date.");
      return;
    }
    if (!postFile) {
      toast.error("Please upload a Post Frame (1:1 PNG) before adding.");
      setActiveTab("post");
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("companyName", trimmedCompany);
      formData.append("personName", trimmedPerson);
      formData.append("whatsappNo", formatIndianWhatsapp(localDigits));
      formData.append("startDate", startDate);
      formData.append("endDate", endDate);
      formData.append("category", category);
      formData.append("postFrame", postFile);
      if (reelFile) {
        formData.append("reelFrame", reelFile);
      }

      const response = await fetch("/api/clients", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json()) as {
        client?: ClientFrame;
        error?: string;
      };

      if (!response.ok || !payload.client) {
        throw new Error(payload.error || "Failed to create client entry.");
      }

      onAddClient(payload.client);
      toast.success(
        `Added ${payload.client.companyName} (${payload.client.globalId} · ${payload.client.separateId})`
      );
      resetForm();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to save client entry."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs ring-0">
      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        <CardHeader className="px-0">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base font-semibold text-slate-900">
                New Client Frame Entry
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Register client details, subscription dates, and transparent PNG frame overlays.
              </CardDescription>
            </div>
            <span className="inline-flex w-fit items-center gap-1.5 rounded-md border border-slate-200/80 bg-slate-50 px-2.5 py-1 font-mono text-xs tabular-nums text-slate-600">
              Next Slot: <strong className="text-slate-900">{nextSeparateId}</strong>
            </span>
          </div>
        </CardHeader>

        <CardContent className="px-0">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-8">
              {/* Row 1: ID (col-span-2), Company Name (col-span-5), Person Name (col-span-5) */}
              <div className="grid grid-cols-12 gap-4">
                <div className="col-span-12 space-y-1.5 sm:col-span-2">
                  <Label
                    htmlFor="entry-global-id"
                    className="text-xs font-medium text-slate-700"
                  >
                    ID
                  </Label>
                  <Input
                    id="entry-global-id"
                    value={nextGlobalId}
                    readOnly
                    tabIndex={-1}
                    className="h-9 rounded-lg border-slate-200/80 bg-slate-50 font-mono text-xs font-semibold tabular-nums text-slate-700"
                  />
                </div>

                <div className="col-span-12 space-y-1.5 sm:col-span-5">
                  <Label
                    htmlFor="entry-company-name"
                    className="text-xs font-medium text-slate-700"
                  >
                    Company Name
                  </Label>
                  <Input
                    id="entry-company-name"
                    value={companyName}
                    onChange={(event) => setCompanyName(event.target.value)}
                    placeholder="e.g. Aarav Jewelcraft Pvt Ltd"
                    required
                    className="h-9 rounded-lg border-slate-200/80 bg-white text-sm text-slate-900 placeholder:text-slate-400"
                  />
                </div>

                <div className="col-span-12 space-y-1.5 sm:col-span-5">
                  <Label
                    htmlFor="entry-person-name"
                    className="text-xs font-medium text-slate-700"
                  >
                    Person Name
                  </Label>
                  <Input
                    id="entry-person-name"
                    value={personName}
                    onChange={(event) => setPersonName(event.target.value)}
                    placeholder="e.g. Aarav Patel"
                    required
                    className="h-9 rounded-lg border-slate-200/80 bg-white text-sm text-slate-900 placeholder:text-slate-400"
                  />
                </div>
              </div>

              {/* Row 2: WhatsApp No. (col-span-4), Start Date (col-span-4), End Date (col-span-4) */}
              <div className="grid grid-cols-12 gap-4">
                <div className="col-span-12 space-y-1.5 sm:col-span-4">
                  <Label
                    htmlFor="entry-whatsapp"
                    className="text-xs font-medium text-slate-700"
                  >
                    WhatsApp No.
                  </Label>
                  <div className="flex h-9 items-center overflow-hidden rounded-lg border border-slate-200/80 bg-white transition-colors focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
                    <span className="flex h-full shrink-0 items-center border-r border-slate-200/80 bg-slate-50 px-2.5 font-mono text-xs font-medium tabular-nums text-slate-600">
                      +91
                    </span>
                    <Input
                      id="entry-whatsapp"
                      type="tel"
                      inputMode="numeric"
                      value={whatsappInput}
                      onChange={(event) => setWhatsappInput(event.target.value)}
                      placeholder="98250 11420"
                      required
                      className="h-full rounded-none border-0 bg-transparent font-mono text-sm tabular-nums text-slate-900 placeholder:text-slate-400 focus-visible:ring-0"
                    />
                  </div>
                </div>

                <div className="col-span-12 space-y-1.5 sm:col-span-4">
                  <Label
                    htmlFor="entry-start-date"
                    className="text-xs font-medium text-slate-700"
                  >
                    Start Date
                  </Label>
                  <Input
                    id="entry-start-date"
                    type="date"
                    value={startDate}
                    onChange={(event) => setStartDate(event.target.value)}
                    required
                    className="h-9 rounded-lg border-slate-200/80 bg-white font-mono text-xs tabular-nums text-slate-900"
                  />
                </div>

                <div className="col-span-12 space-y-1.5 sm:col-span-4">
                  <Label
                    htmlFor="entry-end-date"
                    className="text-xs font-medium text-slate-700"
                  >
                    End Date
                  </Label>
                  <Input
                    id="entry-end-date"
                    type="date"
                    value={endDate}
                    min={startDate || undefined}
                    onChange={(event) => setEndDate(event.target.value)}
                    required
                    className="h-9 rounded-lg border-slate-200/80 bg-white font-mono text-xs tabular-nums text-slate-900"
                  />
                </div>
              </div>

              {/* Row 3: Category segmented control */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-medium text-slate-700">
                    Category
                  </Label>
                  <span className="font-mono text-[11px] tabular-nums text-slate-500">
                    Category ID: {nextSeparateId}
                  </span>
                </div>
                <div
                  role="group"
                  aria-label="Client category"
                  className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1"
                >
                  {CATEGORY_OPTIONS.map((option) => {
                    const isActive = category === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => setCategory(option.value)}
                        className={cn(
                          "rounded-md px-3 py-1.5 text-xs font-medium transition-all",
                          isActive
                            ? "bg-white text-slate-900 shadow-xs"
                            : "text-slate-600 hover:text-slate-900"
                        )}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right 4 columns: Post/Reel Frame tabs + live checkerboard preview */}
            <div className="lg:col-span-4">
              <Tabs
                value={activeTab}
                onValueChange={(value) => {
                  if (value === "post" || value === "reel") {
                    setActiveTab(value);
                  }
                }}
                className="gap-3"
              >
                <TabsList className="flex h-auto w-full flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
                  <TabsTrigger
                    value="post"
                    className="h-auto min-h-7 flex-1 rounded-md px-2.5 py-1.5 text-center text-[11px] leading-tight font-medium whitespace-normal data-active:bg-white data-active:text-slate-900 data-active:shadow-xs"
                  >
                    Post Frame (1080×1080 PNG)
                  </TabsTrigger>
                  <TabsTrigger
                    value="reel"
                    className="h-auto min-h-7 flex-1 rounded-md px-2.5 py-1.5 text-center text-[11px] leading-tight font-medium whitespace-normal data-active:bg-white data-active:text-slate-900 data-active:shadow-xs"
                  >
                    Reel Frame (1080×1080 PNG, Optional)
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="post">
                  <FrameDropzone
                    slot="post"
                    title="Post Frame (1080×1080 PNG)"
                    aspectHint="Exact 1080 × 1080 px PNG"
                    previewUrl={postFrameUrl}
                    fileName={postFileName}
                    onSelectFile={handleSelectFrameFile}
                    onClear={handleClearFrame}
                  />
                </TabsContent>

                <TabsContent value="reel">
                  <FrameDropzone
                    slot="reel"
                    title="Reel Frame (1080×1080 PNG, Optional)"
                    aspectHint="Exact 1080 × 1080 px PNG (Optional)"
                    previewUrl={reelFrameUrl}
                    fileName={reelFileName}
                    onSelectFile={handleSelectFrameFile}
                    onClear={handleClearFrame}
                  />
                </TabsContent>
              </Tabs>
            </div>
          </div>
        </CardContent>

        <CardFooter className="justify-end border-t border-slate-200/80 px-0 pt-4">
          <Button
            type="submit"
            disabled={isSubmitting}
            className="h-10 rounded-lg bg-slate-900 px-6 text-sm font-medium text-white shadow-xs hover:bg-slate-800"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                <span>Saving Entry...</span>
              </>
            ) : (
              <span>Add Entry</span>
            )}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
