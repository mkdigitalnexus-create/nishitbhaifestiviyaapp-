"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Film,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Pencil,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { SwapActionBar } from "@/components/tables/SwapActionBar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { resolveStorageSrc } from "@/lib/media";
import { assertExactMediaDimensions } from "@/lib/media-client";
import { IMAGE_ACCEPT_ATTR, isSupportedImageFile } from "@/lib/media-spec";
import { formatBytes } from "@/lib/zip";
import { cn } from "@/lib/utils";
import type { Category, ClientAsset, ClientFrame } from "@/types";

export interface CategoryTablesProps {
  clients: ClientFrame[];
  onUpdateClient: (updated: ClientFrame) => void;
  onDeleteClient: (id: string) => Promise<boolean>;
  onSwapWhatsapp: (idA: string, idB: string) => Promise<boolean>;
  onSwapSequence: (idA: string, idB: string) => Promise<boolean>;
}

const CATEGORY_TABS: { value: Category; label: string }[] = [
  { value: "white", label: "White" },
  { value: "black", label: "Black" },
  { value: "politics", label: "Politics" },
  { value: "gujarati", label: "Gujarati" },
];

const PAGE_SIZE_OPTIONS = ["10", "25", "50"] as const;

function extractOrderNumber(separateId: string): number {
  const match = separateId.match(/(\d+)$/);
  return match ? Number.parseInt(match[1], 10) : Number.MAX_SAFE_INTEGER;
}

function triggerAssetDownload(urlOrPath: string, baseName: string) {
  const resolvedUrl = resolveStorageSrc(urlOrPath);
  const isSvg = resolvedUrl.startsWith("data:image/svg+xml");
  const extension = isSvg ? "svg" : "png";
  const anchor = document.createElement("a");
  anchor.href = resolvedUrl;
  anchor.download = `${baseName}.${extension}`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

function handleDownloadFrames(client: ClientFrame) {
  const slug = client.separateId.toLowerCase();
  triggerAssetDownload(client.postFrameUrl, `${slug}-post-frame`);
  if (client.reelFrameUrl) {
    window.setTimeout(() => {
      if (client.reelFrameUrl) {
        triggerAssetDownload(client.reelFrameUrl, `${slug}-reel-frame`);
      }
    }, 120);
  }
  toast.success(
    client.reelFrameUrl
      ? `Downloading Post & Reel frames for ${client.companyName}.`
      : `Downloading Post frame for ${client.companyName}.`
  );
}

interface FrameThumbBadgeProps {
  src: string;
  label: string;
  onClick: () => void;
}

function FrameThumbBadge({ src, label, onClick }: FrameThumbBadgeProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={`Preview ${label} frame`}
      className="bg-checkerboard group relative inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200/80 shadow-xs transition-colors hover:border-indigo-400"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={resolveStorageSrc(src)}
        alt={`${label} thumbnail`}
        className="size-full object-contain p-0.5"
      />
      <span className="sr-only">{label}</span>
    </button>
  );
}

interface ViewFramesDialogProps {
  client: ClientFrame;
  onClose: () => void;
}

function ViewFramesDialog({ client, onClose }: ViewFramesDialogProps) {
  const [assets, setAssets] = useState<ClientAsset[]>([]);
  const [isLoadingAssets, setIsLoadingAssets] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/clients/${client.id}/assets`, { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { assets?: ClientAsset[] }) => {
        if (cancelled) return;
        setAssets(data.assets ?? []);
        setIsLoadingAssets(false);
      })
      .catch(() => {
        if (cancelled) return;
        setIsLoadingAssets(false);
      });
    return () => {
      cancelled = true;
    };
  }, [client.id]);

  const handleCopyPortalLink = async () => {
    const portalUrl = `${window.location.origin}/portal/${client.id}`;
    try {
      await navigator.clipboard.writeText(portalUrl);
      toast.success(`Copied customer portal link for ${client.companyName}`);
    } catch {
      toast.info(portalUrl);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200/80 bg-white p-6 shadow-lg sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold text-slate-900">
            {client.companyName}
          </DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-mono tabular-nums text-slate-700">
              {client.globalId} · {client.separateId}
            </span>
            <span>•</span>
            <span>{client.personName}</span>
            <span>•</span>
            <span className="font-mono tabular-nums">{client.whatsappNo}</span>
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700">
              <span>Post Frame (1080×1080)</span>
              <span className="font-mono text-[11px] text-slate-500">
                1:1 PNG
              </span>
            </div>
            <div className="bg-checkerboard flex h-52 items-center justify-center overflow-hidden rounded-xl border border-slate-200/80 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={resolveStorageSrc(client.postFrameUrl)}
                alt={`${client.companyName} post frame`}
                className="max-h-full max-w-full object-contain"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700">
              <span>Reel Frame (1080×1080)</span>
              <span className="font-mono text-[11px] text-slate-500">
                {client.reelFrameUrl ? "1:1 PNG" : "Not provided"}
              </span>
            </div>
            <div className="bg-checkerboard flex h-52 items-center justify-center overflow-hidden rounded-xl border border-slate-200/80 p-3">
              {client.reelFrameUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={resolveStorageSrc(client.reelFrameUrl)}
                  alt={`${client.companyName} reel frame`}
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <span className="rounded-md bg-white/90 px-3 py-1.5 text-xs text-slate-500 ring-1 ring-slate-200/80">
                  No Reel frame uploaded
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Customer-Only Assigned Assets Section */}
        <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-slate-900">
                Assigned Customer Assets
              </h4>
              <p className="text-[11px] text-slate-500">
                Customer portal gives {client.companyName} access only to their own outputs.
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                Mobile API: /api/mobile/customer/{client.separateId}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={handleCopyPortalLink}
                className="h-7 rounded-md border-slate-200/80 bg-white text-[11px]"
              >
                <Copy className="size-3" aria-hidden="true" />
                <span>Copy Portal Link</span>
              </Button>
              <a
                href={`/portal/${client.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200/80 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
              >
                <ExternalLink className="size-3" aria-hidden="true" />
                <span>Open Portal</span>
              </a>
              {assets.length > 0 && (
                <a
                  href={`/api/clients/${client.id}/assets/download`}
                  download
                  className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-600 px-2.5 text-[11px] font-medium text-white hover:bg-emerald-700"
                >
                  <Download className="size-3" aria-hidden="true" />
                  <span>Client ZIP ({assets.length})</span>
                </a>
              )}
            </div>
          </div>

          {isLoadingAssets ? (
            <div className="flex items-center gap-2 py-2 text-xs text-slate-500">
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              <span>Loading assigned assets...</span>
            </div>
          ) : assets.length === 0 ? (
            <p className="text-xs text-slate-500">
              No batch outputs assigned to this customer yet.
            </p>
          ) : (
            <ul className="max-h-48 divide-y divide-slate-200/80 overflow-y-auto rounded-lg border border-slate-200/80 bg-white">
              {assets.map((asset) => (
                <li
                  key={asset.id}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded border border-slate-200/80 bg-slate-50 text-slate-600">
                      {asset.mediaType === "post" ? (
                        <ImageIcon className="size-3.5" aria-hidden="true" />
                      ) : (
                        <Film className="size-3.5" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-mono text-[11px] font-medium text-slate-800">
                        {asset.outputFilename}
                      </p>
                      <p className="font-mono text-[10px] tabular-nums text-slate-500">
                        {asset.width}×{asset.height} · {formatBytes(asset.fileSize)}
                        {asset.batchDate ? ` · ${asset.batchDate}` : ""}
                      </p>
                    </div>
                  </div>
                  <a
                    href={`/api/clients/${client.id}/assets/${asset.id}/download`}
                    download
                    className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-slate-200/80 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="size-3" aria-hidden="true" />
                    <span>Download</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <DialogFooter className="items-center justify-between border-t border-slate-200/80 pt-4 sm:justify-between">
          <span className="font-mono text-xs tabular-nums text-slate-500">
            Validity: {client.startDate} → {client.endDate}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleDownloadFrames(client)}
              className="rounded-lg border-slate-200/80"
            >
              <Download className="size-3.5" aria-hidden="true" />
              <span>Download Frame</span>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={onClose}
              className="rounded-lg bg-slate-900 text-white hover:bg-slate-800"
            >
              Close
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface EditClientDialogProps {
  client: ClientFrame;
  onSave: (updated: ClientFrame) => void;
  onClose: () => void;
}

function EditClientDialog({ client, onSave, onClose }: EditClientDialogProps) {
  const [companyName, setCompanyName] = useState(client.companyName);
  const [personName, setPersonName] = useState(client.personName);
  const [whatsappNo, setWhatsappNo] = useState(client.whatsappNo);
  const [startDate, setStartDate] = useState(client.startDate);
  const [endDate, setEndDate] = useState(client.endDate);
  const [postFrameUrl, setPostFrameUrl] = useState(client.postFrameUrl);
  const [postFrameFile, setPostFrameFile] = useState<File | null>(null);
  const [reelFrameUrl, setReelFrameUrl] = useState(client.reelFrameUrl ?? "");
  const [reelFrameFile, setReelFrameFile] = useState<File | null>(null);
  const [removeReelFrame, setRemoveReelFrame] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const postInputRef = useRef<HTMLInputElement>(null);
  const reelInputRef = useRef<HTMLInputElement>(null);

  const handleClose = () => {
    if (postFrameUrl.startsWith("blob:")) {
      URL.revokeObjectURL(postFrameUrl);
    }
    if (reelFrameUrl.startsWith("blob:")) {
      URL.revokeObjectURL(reelFrameUrl);
    }
    onClose();
  };

  const frameSlots = [
    {
      key: "post" as const,
      label: "Post Frame (1080×1080 PNG)",
      value: postFrameUrl,
      ref: postInputRef,
      optional: false,
      onFile: (file: File, url: string) => {
        if (postFrameUrl.startsWith("blob:")) {
          URL.revokeObjectURL(postFrameUrl);
        }
        setPostFrameFile(file);
        setPostFrameUrl(url);
      },
      onClear: undefined,
    },
    {
      key: "reel" as const,
      label: "Reel Frame (1080×1080 PNG)",
      value: reelFrameUrl,
      ref: reelInputRef,
      optional: true,
      onFile: (file: File, url: string) => {
        if (reelFrameUrl.startsWith("blob:")) {
          URL.revokeObjectURL(reelFrameUrl);
        }
        setReelFrameFile(file);
        setReelFrameUrl(url);
        setRemoveReelFrame(false);
      },
      onClear: () => {
        if (reelFrameUrl.startsWith("blob:")) {
          URL.revokeObjectURL(reelFrameUrl);
        }
        setReelFrameFile(null);
        setReelFrameUrl("");
        setRemoveReelFrame(true);
      },
    },
  ];

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;

    if (!companyName.trim() || !personName.trim() || !whatsappNo.trim()) {
      toast.error("Company Name, Person Name, and WhatsApp No. are required.");
      return;
    }
    if (!startDate || !endDate || endDate < startDate) {
      toast.error("Please provide a valid Start Date and End Date.");
      return;
    }
    if (!postFrameUrl) {
      toast.error("Post Frame is required.");
      return;
    }

    setIsSaving(true);
    try {
      const formData = new FormData();
      formData.append("companyName", companyName.trim());
      formData.append("personName", personName.trim());
      formData.append("whatsappNo", whatsappNo.trim());
      formData.append("startDate", startDate);
      formData.append("endDate", endDate);
      if (postFrameFile) {
        formData.append("postFrame", postFrameFile);
      }
      if (reelFrameFile) {
        formData.append("reelFrame", reelFrameFile);
      } else if (removeReelFrame) {
        formData.append("removeReelFrame", "true");
      }

      const response = await fetch(`/api/clients/${client.id}`, {
        method: "PATCH",
        body: formData,
      });

      const payload = (await response.json()) as {
        client?: ClientFrame;
        error?: string;
      };

      if (!response.ok || !payload.client) {
        throw new Error(payload.error || "Failed to update client entry.");
      }

      onSave(payload.client);
      handleClose();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to update client entry."
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-lg sm:max-w-xl">
        <form onSubmit={handleSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-slate-900">
              Edit Client Entry
            </DialogTitle>
            <DialogDescription className="font-mono text-xs tabular-nums text-slate-500">
              {client.globalId} · {client.separateId} ({client.category})
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-company" className="text-xs text-slate-700">
                Company Name
              </Label>
              <Input
                id="edit-company"
                value={companyName}
                onChange={(event) => setCompanyName(event.target.value)}
                className="h-9 rounded-lg border-slate-200/80 bg-white"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-person" className="text-xs text-slate-700">
                Person Name
              </Label>
              <Input
                id="edit-person"
                value={personName}
                onChange={(event) => setPersonName(event.target.value)}
                className="h-9 rounded-lg border-slate-200/80 bg-white"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="edit-whatsapp" className="text-xs text-slate-700">
                WhatsApp No.
              </Label>
              <Input
                id="edit-whatsapp"
                value={whatsappNo}
                onChange={(event) => setWhatsappNo(event.target.value)}
                className="h-9 rounded-lg border-slate-200/80 bg-white font-mono text-sm tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-start" className="text-xs text-slate-700">
                Start Date
              </Label>
              <Input
                id="edit-start"
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                className="h-9 rounded-lg border-slate-200/80 bg-white font-mono text-xs tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-end" className="text-xs text-slate-700">
                End Date
              </Label>
              <Input
                id="edit-end"
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(event) => setEndDate(event.target.value)}
                className="h-9 rounded-lg border-slate-200/80 bg-white font-mono text-xs tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {frameSlots.map((slot) => (
              <div key={slot.key} className="space-y-1.5">
                <Label className="text-xs text-slate-700">{slot.label}</Label>
                <input
                  ref={slot.ref}
                  type="file"
                  accept={IMAGE_ACCEPT_ATTR}
                  className="sr-only"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file) return;
                    if (!isSupportedImageFile(file)) {
                      toast.error(
                        "Please select a valid image file (PNG, JPG, JPEG, WebP, GIF, AVIF)."
                      );
                      return;
                    }
                    try {
                      await assertExactMediaDimensions(file, "image");
                      slot.onFile(file, URL.createObjectURL(file));
                    } catch (err) {
                      toast.error(
                        err instanceof Error
                          ? err.message
                          : "Frame must be exactly 1080×1080 px."
                      );
                    }
                  }}
                />
                <div className="bg-checkerboard flex h-28 items-center justify-between gap-3 rounded-xl border border-slate-200/80 p-3">
                  {slot.value ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={resolveStorageSrc(slot.value)}
                      alt={slot.label}
                      className="max-h-full max-w-20 object-contain"
                    />
                  ) : (
                    <span className="text-xs text-slate-500">None</span>
                  )}
                  <div className="flex flex-col gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() => slot.ref.current?.click()}
                      className="rounded-md border-slate-200/80 bg-white"
                    >
                      <ImagePlus className="size-3" aria-hidden="true" />
                      <span>{slot.value ? "Replace" : "Upload"}</span>
                    </Button>
                    {slot.optional && slot.value && slot.onClear && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={slot.onClear}
                        className="rounded-md text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <DialogFooter className="border-t border-slate-200/80 pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={isSaving}
              onClick={handleClose}
              className="rounded-lg border-slate-200/80"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-slate-900 text-white hover:bg-slate-800"
            >
              {isSaving ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save Changes</span>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface DeleteClientDialogProps {
  client: ClientFrame | null;
  onConfirm: (id: string) => Promise<boolean>;
  onClose: () => void;
}

function DeleteClientDialog({
  client,
  onConfirm,
  onClose,
}: DeleteClientDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false);

  return (
    <Dialog
      open={client !== null}
      onOpenChange={(open) => !open && !isDeleting && onClose()}
    >
      <DialogContent className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-lg sm:max-w-md">
        {client && (
          <>
            <DialogHeader>
              <DialogTitle className="text-base font-semibold text-slate-900">
                Delete Client Entry?
              </DialogTitle>
              <DialogDescription className="text-sm text-slate-600">
                This will remove{" "}
                <strong className="font-medium text-slate-900">
                  {client.companyName}
                </strong>{" "}
                (
                <span className="font-mono text-xs tabular-nums">
                  {client.globalId} · {client.separateId}
                </span>
                ) from the directory.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={isDeleting}
                onClick={onClose}
                className="rounded-lg border-slate-200/80"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={isDeleting}
                onClick={async () => {
                  setIsDeleting(true);
                  const deleted = await onConfirm(client.id);
                  setIsDeleting(false);
                  if (deleted) {
                    onClose();
                  }
                }}
                className="rounded-lg"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <span>Delete Entry</span>
                )}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function CategoryTables({
  clients,
  onUpdateClient,
  onDeleteClient,
  onSwapWhatsapp,
  onSwapSequence,
}: CategoryTablesProps) {
  const [activeCategory, setActiveCategory] = useState<Category>("black");
  const [searchQuery, setSearchQuery] = useState("");
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [viewingClient, setViewingClient] = useState<ClientFrame | null>(null);
  const [editingClient, setEditingClient] = useState<ClientFrame | null>(null);
  const [deletingClient, setDeletingClient] = useState<ClientFrame | null>(null);

  const countsByCategory = useMemo(() => {
    const counts: Record<Category, number> = {
      white: 0,
      black: 0,
      politics: 0,
      gujarati: 0,
    };
    for (const client of clients) {
      counts[client.category] += 1;
    }
    return counts;
  }, [clients]);

  const filteredClients = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return clients
      .filter((client) => client.category === activeCategory)
      .filter((client) => {
        if (!query) return true;
        return (
          client.companyName.toLowerCase().includes(query) ||
          client.personName.toLowerCase().includes(query) ||
          client.whatsappNo.toLowerCase().includes(query)
        );
      })
      .sort(
        (a, b) =>
          extractOrderNumber(a.separateId) - extractOrderNumber(b.separateId)
      );
  }, [clients, activeCategory, searchQuery]);

  const totalEntries = filteredClients.length;
  const totalPages = Math.max(1, Math.ceil(totalEntries / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedClients = filteredClients.slice(
    startIndex,
    startIndex + pageSize
  );

  const showingFrom = totalEntries === 0 ? 0 : startIndex + 1;
  const showingTo = Math.min(startIndex + pageSize, totalEntries);

  const selectedClients = useMemo(
    () =>
      selectedIds
        .map((id) => clients.find((client) => client.id === id))
        .filter((client): client is ClientFrame => Boolean(client)),
    [clients, selectedIds]
  );

  const handleToggleRow = (id: string, checked: boolean) => {
    if (checked) {
      if (selectedIds.includes(id)) return;
      if (selectedIds.length >= 2) {
        toast.info("Select any 2 rows at a time. Clear or uncheck one first.");
        return;
      }
      setSelectedIds((prev) => [...prev, id]);
    } else {
      setSelectedIds((prev) => prev.filter((item) => item !== id));
    }
  };

  const handleCategoryChange = (value: unknown) => {
    if (
      value === "white" ||
      value === "black" ||
      value === "politics" ||
      value === "gujarati"
    ) {
      setActiveCategory(value);
      setCurrentPage(1);
      setSelectedIds([]);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-xs">
      <div className="space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <Tabs value={activeCategory} onValueChange={handleCategoryChange}>
            <TabsList className="inline-flex h-auto flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
              {CATEGORY_TABS.map((tab) => {
                const isActive = activeCategory === tab.value;
                return (
                  <TabsTrigger
                    key={tab.value}
                    value={tab.value}
                    className="h-8 gap-1.5 rounded-md px-3 text-xs font-medium data-active:bg-white data-active:text-slate-900 data-active:shadow-xs"
                  >
                    <span>{tab.label}</span>
                    <Badge
                      variant="secondary"
                      className={cn(
                        "h-5 rounded-md px-1.5 font-mono text-[11px] tabular-nums",
                        isActive
                          ? "bg-slate-900 text-white"
                          : "bg-slate-200/70 text-slate-600"
                      )}
                    >
                      ({countsByCategory[tab.value]})
                    </Badge>
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </Tabs>

          <p className="text-xs text-slate-500">
            Select any 2 rows to swap WhatsApp numbers or sequence
          </p>
        </div>

        {/* Table Toolbar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search company, name, WhatsApp..."
              aria-label="Search client entries"
              className="h-9 w-full rounded-lg border-slate-200/80 bg-white pl-9 text-sm text-slate-900 placeholder:text-slate-400 sm:w-72"
            />
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span>Rows per page</span>
            <Select
              value={String(pageSize)}
              onValueChange={(value) => {
                if (value) {
                  setPageSize(Number.parseInt(value, 10));
                  setCurrentPage(1);
                }
              }}
            >
              <SelectTrigger
                size="sm"
                aria-label="Entries per page"
                className="h-8 w-20 rounded-lg border-slate-200/80 bg-white font-mono text-xs tabular-nums text-slate-800"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl border border-slate-200/80 bg-white shadow-md">
                {PAGE_SIZE_OPTIONS.map((option) => (
                  <SelectItem
                    key={option}
                    value={option}
                    className="rounded-lg font-mono text-xs tabular-nums"
                  >
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Data Table */}
        <div className="overflow-hidden rounded-xl border border-slate-200/80">
          <Table>
            <TableHeader className="bg-slate-50/70">
              <TableRow className="border-b border-slate-200/80 hover:bg-transparent">
                <TableHead className="w-10 px-3">
                  <span className="sr-only">Select</span>
                </TableHead>
                <TableHead className="text-xs font-medium text-slate-500">
                  Sep. ID
                </TableHead>
                <TableHead className="text-xs font-medium text-slate-500">
                  ID
                </TableHead>
                <TableHead className="text-xs font-medium text-slate-500">
                  Company Name
                </TableHead>
                <TableHead className="text-xs font-medium text-slate-500">
                  Name
                </TableHead>
                <TableHead className="text-xs font-medium text-slate-500">
                  WhatsApp No.
                </TableHead>
                <TableHead className="text-xs font-medium text-slate-500">
                  Frames
                </TableHead>
                <TableHead className="text-right text-xs font-medium text-slate-500">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedClients.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={8}
                    className="h-28 text-center text-sm text-slate-500"
                  >
                    {searchQuery.trim()
                      ? `No entries in ${activeCategory} match "${searchQuery.trim()}".`
                      : `No entries in ${activeCategory} yet. Add one above to get started.`}
                  </TableCell>
                </TableRow>
              ) : (
                paginatedClients.map((client) => {
                  const isChecked = selectedIds.includes(client.id);
                  return (
                    <TableRow
                      key={client.id}
                      data-state={isChecked ? "selected" : undefined}
                      className="h-12 border-b border-slate-200/80 transition-colors hover:bg-slate-50/80 data-[state=selected]:bg-indigo-50/40"
                    >
                      <TableCell className="w-10 px-3">
                        <Checkbox
                          checked={isChecked}
                          onCheckedChange={(checked) =>
                            handleToggleRow(client.id, Boolean(checked))
                          }
                          aria-label={`Select ${client.companyName}`}
                        />
                      </TableCell>
                      <TableCell className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                        {client.separateId}
                      </TableCell>
                      <TableCell className="font-mono text-xs tabular-nums text-slate-500">
                        {client.globalId}
                      </TableCell>
                      <TableCell className="font-medium text-slate-900">
                        {client.companyName}
                      </TableCell>
                      <TableCell className="text-slate-700">
                        {client.personName}
                      </TableCell>
                      <TableCell className="font-mono text-xs tabular-nums text-slate-700">
                        {client.whatsappNo}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <FrameThumbBadge
                            src={client.postFrameUrl}
                            label="Post"
                            onClick={() => setViewingClient(client)}
                          />
                          {client.reelFrameUrl && (
                            <FrameThumbBadge
                              src={client.reelFrameUrl}
                              label="Reel"
                              onClick={() => setViewingClient(client)}
                            />
                          )}
                          {(client.assetCount ?? 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => setViewingClient(client)}
                              title="View assigned customer outputs"
                              className="ml-1 inline-flex h-6 items-center rounded-md border border-emerald-200 bg-emerald-50 px-1.5 font-mono text-[11px] font-medium tabular-nums text-emerald-700 hover:bg-emerald-100"
                            >
                              {client.assetCount} out
                            </button>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center justify-end gap-0.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setViewingClient(client)}
                            aria-label={`View frames for ${client.companyName}`}
                            className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Eye className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setEditingClient(client)}
                            aria-label={`Edit ${client.companyName}`}
                            className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDownloadFrames(client)}
                            aria-label={`Download frames for ${client.companyName}`}
                            className="h-8 w-8 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Download className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeletingClient(client)}
                            aria-label={`Delete ${client.companyName}`}
                            className="h-8 w-8 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-col items-center justify-between gap-3 pt-1 sm:flex-row">
          <p className="text-xs text-slate-500">
            Showing{" "}
            <span className="font-mono font-medium tabular-nums text-slate-800">
              {showingFrom}
            </span>{" "}
            to{" "}
            <span className="font-mono font-medium tabular-nums text-slate-800">
              {showingTo}
            </span>{" "}
            of{" "}
            <span className="font-mono font-medium tabular-nums text-slate-800">
              {totalEntries}
            </span>{" "}
            entries
          </p>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
              className="h-8 rounded-lg border-slate-200/80 bg-white px-2.5 text-xs text-slate-700"
            >
              <ChevronLeft className="size-3.5" aria-hidden="true" />
              <span>Prev</span>
            </Button>
            <span className="font-mono text-xs tabular-nums text-slate-600">
              {safePage} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() =>
                setCurrentPage((prev) => Math.min(totalPages, prev + 1))
              }
              className="h-8 rounded-lg border-slate-200/80 bg-white px-2.5 text-xs text-slate-700"
            >
              <span>Next</span>
              <ChevronRight className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>

      {/* Modals */}
      {viewingClient && (
        <ViewFramesDialog
          key={viewingClient.id}
          client={viewingClient}
          onClose={() => setViewingClient(null)}
        />
      )}

      {editingClient && (
        <EditClientDialog
          key={editingClient.id}
          client={editingClient}
          onSave={onUpdateClient}
          onClose={() => setEditingClient(null)}
        />
      )}

      <DeleteClientDialog
        client={deletingClient}
        onConfirm={async (id) => {
          const deleted = await onDeleteClient(id);
          if (deleted) {
            setSelectedIds((prev) => prev.filter((item) => item !== id));
          }
          return deleted;
        }}
        onClose={() => setDeletingClient(null)}
      />

      {/* Floating 2-row Swap Action Bar */}
      <SwapActionBar
        selectedClients={selectedClients}
        onSwapWhatsapp={async () => {
          if (selectedClients.length === 2) {
            const swapped = await onSwapWhatsapp(
              selectedClients[0].id,
              selectedClients[1].id
            );
            if (swapped) {
              setSelectedIds([]);
            }
          }
        }}
        onSwapSequence={async () => {
          if (selectedClients.length === 2) {
            const swapped = await onSwapSequence(
              selectedClients[0].id,
              selectedClients[1].id
            );
            if (swapped) {
              setSelectedIds([]);
            }
          }
        }}
        onClear={() => setSelectedIds([])}
      />
    </section>
  );
}
