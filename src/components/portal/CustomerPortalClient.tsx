"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BellRing,
  Download,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  PackageOpen,
  RefreshCw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { resolveStorageSrc } from "@/lib/media";
import { formatBytes } from "@/lib/zip";
import { cn } from "@/lib/utils";
import type { ClientAsset, ClientFrame } from "@/types";

type MediaFilter = "all" | "post" | "reel";

interface CustomerSummary {
  batchDate: string;
  todayCount: number;
  totalAssets: number;
  hasNewAssets: boolean;
  notificationText: string;
  lastUpdatedAt: string | null;
}

export function CustomerPortalClient({ clientId }: { clientId: string }) {
  const [client, setClient] = useState<ClientFrame | null>(null);
  const [assets, setAssets] = useState<ClientAsset[]>([]);
  const [summary, setSummary] = useState<CustomerSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>("all");
  const [dateFilter, setDateFilter] = useState("");

  const fetchCustomerPortal = useCallback(async () => {
    const res = await fetch(`/api/clients/${clientId}/assets`, {
      cache: "no-store",
    });
    const data = (await res.json()) as {
      client?: ClientFrame;
      summary?: CustomerSummary;
      assets?: ClientAsset[];
      error?: string;
    };
    if (!res.ok || !data.client) {
      throw new Error(data.error || "Unable to load your assets.");
    }
    return data;
  }, [clientId]);

  useEffect(() => {
    let cancelled = false;

    const load = () => {
      fetchCustomerPortal()
        .then((data) => {
          if (cancelled) return;
          setClient(data.client ?? null);
          setSummary(data.summary ?? null);
          setAssets(data.assets ?? []);
          setIsLoading(false);
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          setErrorMessage(
            error instanceof Error ? error.message : "Failed to load portal."
          );
          setIsLoading(false);
        });
    };

    load();
    const intervalId = window.setInterval(load, 15000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [fetchCustomerPortal]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    try {
      const data = await fetchCustomerPortal();
      setClient(data.client ?? null);
      setSummary(data.summary ?? null);
      setAssets(data.assets ?? []);
    } catch {
      // Keep current view on transient refresh failure
    } finally {
      setIsRefreshing(false);
    }
  };

  const filteredAssets = useMemo(() => {
    return assets.filter((asset) => {
      if (mediaFilter !== "all" && asset.mediaType !== mediaFilter) {
        return false;
      }
      if (dateFilter && asset.batchDate !== dateFilter) {
        return false;
      }
      return true;
    });
  }, [assets, mediaFilter, dateFilter]);

  const postCount = useMemo(
    () => assets.filter((asset) => asset.mediaType === "post").length,
    [assets]
  );
  const reelCount = useMemo(
    () => assets.filter((asset) => asset.mediaType === "reel").length,
    [assets]
  );

  const zipDownloadHref = useMemo(() => {
    const query = new URLSearchParams();
    if (mediaFilter !== "all") {
      query.set("mediaType", mediaFilter);
    }
    const qs = query.toString();
    return `/api/clients/${clientId}/assets/download${qs ? `?${qs}` : ""}`;
  }, [clientId, mediaFilter]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <header className="sticky top-0 z-30 h-16 border-b border-slate-200 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-900 text-white shadow-xs">
              <Layers className="size-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-sm font-semibold text-slate-900">
                  {client ? client.companyName : "Customer Asset Portal"}
                </span>
                {client && (
                  <Badge
                    variant="outline"
                    className="rounded-md border-slate-200/80 bg-slate-50 font-mono text-[11px] tabular-nums text-slate-700"
                  >
                    {client.separateId}
                  </Badge>
                )}
              </div>
              <p className="truncate text-xs text-slate-500">
                {client
                  ? `${client.personName} · Personal Creative Downloads`
                  : "FrameFlow Studio"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {client && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleManualRefresh}
                disabled={isRefreshing}
                className="h-9 rounded-lg border-slate-200/80 bg-white text-xs"
              >
                <RefreshCw
                  className={cn("size-3.5", isRefreshing && "animate-spin")}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Refresh</span>
              </Button>
            )}
            {client && filteredAssets.length > 0 && (
              <a
                href={zipDownloadHref}
                download
                className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg bg-slate-900 px-3.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-slate-800"
              >
                <Download className="size-3.5" aria-hidden="true" />
                <span>Download My Assets (ZIP)</span>
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        {isLoading ? (
          <div className="flex h-64 items-center justify-center rounded-xl border border-slate-200/80 bg-white shadow-xs">
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              <span>Loading your assigned creatives...</span>
            </div>
          </div>
        ) : errorMessage || !client ? (
          <div className="rounded-xl border border-rose-200 bg-white p-8 text-center shadow-xs">
            <p className="text-sm font-medium text-rose-700">
              {errorMessage || "Customer portal not found."}
            </p>
          </div>
        ) : (
          <>
            {/* Live Daily Asset Notification Banner */}
            {summary && (
              <section
                className={cn(
                  "flex flex-col justify-between gap-3 rounded-xl border p-4 shadow-xs sm:flex-row sm:items-center",
                  summary.hasNewAssets
                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                    : "border-slate-200/80 bg-white text-slate-700"
                )}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-lg",
                      summary.hasNewAssets
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-100 text-slate-500"
                    )}
                  >
                    <BellRing className="size-4" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">
                      {summary.notificationText}
                    </p>
                    <p className="font-mono text-xs tabular-nums opacity-75">
                      Date: {summary.batchDate} · Total Assigned Today:{" "}
                      {summary.todayCount}
                    </p>
                  </div>
                </div>
                <Badge
                  variant="outline"
                  className="w-fit rounded-md border-current/20 bg-white/80 font-mono text-xs tabular-nums"
                >
                  {summary.todayCount} ready
                </Badge>
              </section>
            )}

            {/* Customer Summary & Filter Strip */}
            <section className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs sm:flex-row sm:items-center">
              <div className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    { key: "all", label: `All (${assets.length})` },
                    { key: "post", label: `Posts 1080×1080 (${postCount})` },
                    { key: "reel", label: `Reels 1080×1080 (${reelCount})` },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setMediaFilter(item.key)}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-xs font-medium transition-all",
                      mediaFilter === item.key
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <Input
                  type="date"
                  value={dateFilter}
                  onChange={(event) => setDateFilter(event.target.value)}
                  aria-label="Filter by batch date"
                  className="h-9 w-40 rounded-lg border-slate-200/80 bg-white font-mono text-xs tabular-nums"
                />
                {dateFilter && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setDateFilter("")}
                    className="h-9 rounded-lg text-xs text-slate-600"
                  >
                    Clear
                  </Button>
                )}
              </div>
            </section>

            {/* Assigned Assets Grid */}
            {filteredAssets.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-white px-6 py-16 text-center shadow-xs">
                <PackageOpen className="size-8 text-slate-300" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-800">
                  No creatives assigned yet
                </p>
                <p className="text-xs text-slate-500">
                  When new 1080×1080 Posts or Reels are generated for{" "}
                  {client.companyName}, they will appear here for download.
                </p>
              </div>
            ) : (
              <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredAssets.map((asset) => (
                  <article
                    key={asset.id}
                    className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-xs"
                  >
                    <div className="bg-checkerboard flex items-center justify-center border-b border-slate-200/80 p-3">
                      {asset.mediaType === "post" ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={resolveStorageSrc(asset.assetUrl)}
                          alt={asset.outputFilename}
                          className="aspect-square w-full rounded-lg object-contain"
                        />
                      ) : (
                        <video
                          src={resolveStorageSrc(asset.assetUrl)}
                          controls
                          preload="metadata"
                          className="aspect-square w-full rounded-lg bg-slate-950 object-contain"
                        />
                      )}
                    </div>

                    <div className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-mono text-xs font-medium text-slate-900">
                            {asset.outputFilename}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                            {asset.width}×{asset.height} ·{" "}
                            {formatBytes(asset.fileSize)}
                            {asset.batchDate ? ` · ${asset.batchDate}` : ""}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className="shrink-0 gap-1 rounded-md border-slate-200/80 bg-slate-50 text-[11px] capitalize text-slate-700"
                        >
                          {asset.mediaType === "post" ? (
                            <ImageIcon className="size-3" aria-hidden="true" />
                          ) : (
                            <Film className="size-3" aria-hidden="true" />
                          )}
                          <span>{asset.mediaType}</span>
                        </Badge>
                      </div>

                      <a
                        href={`/api/clients/${clientId}/assets/${asset.id}/download`}
                        download
                        className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200/80 bg-slate-900 px-3 text-xs font-medium text-white shadow-xs transition-colors hover:bg-slate-800"
                      >
                        <Download className="size-3.5" aria-hidden="true" />
                        <span>Download</span>
                      </a>
                    </div>
                  </article>
                ))}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
