"use client";

import { startTransition, useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import {
  BatchUploadCard,
  type BatchFileItem,
  type BatchMappedEntry,
} from "@/components/batch/BatchUploadCard";
import { ZipDownloadCard } from "@/components/batch/ZipDownloadCard";
import { NewEntryForm } from "@/components/forms/NewEntryForm";
import { DashboardHeader } from "@/components/layout/DashboardHeader";
import { StoryComposerCard } from "@/components/story/StoryComposerCard";
import { CategoryTables } from "@/components/tables/CategoryTables";
import { Button } from "@/components/ui/button";
import { sortByFileSizeAsc } from "@/lib/batch";
import type { BatchMediaType, Category, ClientFrame, StoryItem } from "@/types";

const CATEGORIES: { key: Category; label: string; dotClass: string }[] = [
  { key: "black", label: "Black", dotClass: "bg-slate-900" },
  {
    key: "white",
    label: "White",
    dotClass: "bg-slate-300 ring-1 ring-slate-400/60",
  },
  { key: "politics", label: "Politics", dotClass: "bg-amber-600" },
  { key: "gujarati", label: "Gujarati", dotClass: "bg-indigo-600" },
];

function extractOrderNumber(separateId: string): number {
  const match = separateId.match(/(\d+)$/);
  return match ? Number.parseInt(match[1], 10) : Number.MAX_SAFE_INTEGER;
}

export default function Home() {
  const [clients, setClients] = useState<ClientFrame[]>([]);
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Batch upload state
  const [batchMediaType, setBatchMediaType] = useState<BatchMediaType>("post");
  const [batchDate, setBatchDate] = useState("");
  const [batchCategory, setBatchCategory] = useState<Category>("black");
  const [batchFiles, setBatchFiles] = useState<BatchFileItem[]>([]);

  const fetchWorkspaceData = useCallback(async () => {
    const [clientsRes, storiesRes] = await Promise.all([
      fetch("/api/clients", { cache: "no-store" }),
      fetch("/api/stories", { cache: "no-store" }),
    ]);

    if (!clientsRes.ok) {
      const errBody = (await clientsRes.json().catch(() => ({}))) as {
        error?: string;
      };
      throw new Error(errBody.error || "Failed to load client frames.");
    }

    if (!storiesRes.ok) {
      const errBody = (await storiesRes.json().catch(() => ({}))) as {
        error?: string;
      };
      throw new Error(errBody.error || "Failed to load stories.");
    }

    const clientsData = (await clientsRes.json()) as {
      clients?: ClientFrame[];
    };
    const storiesData = (await storiesRes.json()) as {
      stories?: StoryItem[];
    };

    return {
      clients: clientsData.clients ?? [],
      stories: storiesData.stories ?? [],
    };
  }, []);

  const handleRetryLoad = async () => {
    setIsLoadingData(true);
    setLoadError(null);
    try {
      const data = await fetchWorkspaceData();
      setClients(data.clients);
      setStories(data.stories);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to connect to FrameFlow backend.";
      setLoadError(message);
      toast.error(message);
    } finally {
      setIsLoadingData(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const today = new Date().toISOString().slice(0, 10);
    startTransition(() => {
      setBatchDate((prev) => prev || today);
    });

    fetchWorkspaceData()
      .then((data) => {
        if (cancelled) return;
        setClients(data.clients);
        setStories(data.stories);
        setIsLoadingData(false);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const message =
          error instanceof Error
            ? error.message
            : "Unable to connect to FrameFlow backend.";
        setLoadError(message);
        setIsLoadingData(false);
        toast.error(message);
      });

    return () => {
      cancelled = true;
    };
  }, [fetchWorkspaceData]);

  const clientCount = clients.length;
  const frameCount = clients.reduce(
    (sum, entry) => sum + 1 + (entry.reelFrameUrl ? 1 : 0),
    0
  );

  const countsByCategory = CATEGORIES.map((cat) => ({
    ...cat,
    count: clients.filter((entry) => entry.category === cat.key).length,
  }));

  const categoryFrameCounts = useMemo(() => {
    const counts: Record<Category, number> = {
      black: 0,
      white: 0,
      politics: 0,
      gujarati: 0,
    };
    for (const client of clients) {
      // Backend reel processing falls back to postFrameUrl if reelFrameUrl is absent.
      const hasFrame =
        batchMediaType === "post"
          ? Boolean(client.postFrameUrl)
          : Boolean(client.reelFrameUrl || client.postFrameUrl);
      if (hasFrame) {
        counts[client.category] += 1;
      }
    }
    return counts;
  }, [clients, batchMediaType]);

  const availableBatchFrames = useMemo(
    () =>
      clients
        .filter((client) => client.category === batchCategory)
        .filter((client) =>
          batchMediaType === "post"
            ? Boolean(client.postFrameUrl)
            : Boolean(client.reelFrameUrl || client.postFrameUrl)
        )
        .sort(
          (a, b) =>
            extractOrderNumber(a.separateId) - extractOrderNumber(b.separateId)
        ),
    [clients, batchCategory, batchMediaType]
  );

  const mappedBatchEntries: BatchMappedEntry[] = useMemo(() => {
    const sortedFiles = sortByFileSizeAsc(batchFiles);
    const frameTotal = availableBatchFrames.length;
    return sortedFiles.map((fileItem, index) => {
      if (frameTotal === 0) {
        return {
          fileItem,
          fileNumber: index + 1,
          frameNumber: null,
          isLoop: false,
          targetFrame: null,
        };
      }
      const frameIndex = index % frameTotal;
      return {
        fileItem,
        fileNumber: index + 1,
        frameNumber: frameIndex + 1,
        isLoop: index >= frameTotal,
        targetFrame: availableBatchFrames[frameIndex],
      };
    });
  }, [batchFiles, availableBatchFrames]);

  const handleAddClient = (newClient: ClientFrame) => {
    setClients((prev) => [newClient, ...prev]);
  };

  const handleUpdateClient = (updated: ClientFrame) => {
    setClients((prev) =>
      prev.map((client) => (client.id === updated.id ? updated : client))
    );
    toast.success(`Updated ${updated.companyName} (${updated.separateId})`);
  };

  const handleDeleteClient = async (id: string): Promise<boolean> => {
    const target = clients.find((client) => client.id === id);
    try {
      const response = await fetch(`/api/clients/${id}`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error || "Failed to delete client entry.");
      }

      setClients((prev) => prev.filter((client) => client.id !== id));
      if (target) {
        toast.success(`Deleted ${target.companyName} (${target.globalId})`);
      }
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to delete client entry."
      );
      return false;
    }
  };

  const executeSwap = async (
    idA: string,
    idB: string,
    mode: "whatsapp" | "sequence"
  ): Promise<boolean> => {
    const first = clients.find((c) => c.id === idA);
    const second = clients.find((c) => c.id === idB);
    if (!first || !second) return false;

    try {
      const response = await fetch("/api/clients/swap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userAId: idA,
          userBId: idB,
          mode,
        }),
      });

      const payload = (await response.json()) as {
        clients?: ClientFrame[];
        error?: string;
      };

      if (!response.ok || !payload.clients) {
        throw new Error(payload.error || "Failed to swap client records.");
      }

      const updatedById = new Map(
        payload.clients.map((item) => [item.id, item])
      );
      setClients((prev) =>
        prev.map((client) => updatedById.get(client.id) ?? client)
      );

      if (mode === "whatsapp") {
        toast.success(
          `Swapped WhatsApp numbers between ${first.companyName} and ${second.companyName}.`
        );
      } else {
        toast.success(
          `Swapped sequence order (${first.separateId} ↔ ${second.separateId}).`
        );
      }
      return true;
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to swap client records."
      );
      return false;
    }
  };

  const handleBatchMediaTypeChange = (mode: BatchMediaType) => {
    if (mode === batchMediaType) return;
    setBatchMediaType(mode);
    setBatchFiles([]);
  };

  const handleAddBatchFiles = (newFiles: File[]) => {
    const items: BatchFileItem[] = newFiles.map((file, idx) => ({
      id:
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${file.name}-${file.size}-${Date.now()}-${idx}`,
      file,
      name: file.name,
      size: file.size,
    }));
    setBatchFiles((prev) => [...prev, ...items]);
  };

  const handleAddStory = (newStory: StoryItem) => {
    setStories((prev) => [newStory, ...prev]);
  };

  const handleDeleteStory = async (id: string) => {
    try {
      const response = await fetch(`/api/stories/${id}`, {
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error || "Failed to remove story.");
      }
      setStories((prev) => prev.filter((story) => story.id !== id));
      toast.success("Removed story.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to remove story."
      );
    }
  };

  return (
    <div className="min-h-screen flex-1 bg-[#F8FAFC]">
      <DashboardHeader clientCount={clientCount} frameCount={frameCount} />

      <main className="mx-auto max-w-[1400px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {loadError && (
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-300/80 bg-amber-50 px-4 py-3 text-xs text-amber-900 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>{loadError}</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => void handleRetryLoad()}
              className="w-fit rounded-md border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
            >
              <RefreshCw className="size-3" aria-hidden="true" />
              <span>Retry</span>
            </Button>
          </div>
        )}

        <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {countsByCategory.map((item) => (
            <div
              key={item.key}
              className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  {item.label}
                </span>
                <span
                  className={`size-2 rounded-full ${item.dotClass}`}
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {isLoadingData ? "—" : item.count}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Active client frames
              </p>
            </div>
          ))}
        </section>

        <section id="new-entry" className="scroll-mt-20">
          <NewEntryForm
            existingClients={clients}
            onAddClient={handleAddClient}
          />
        </section>

        <CategoryTables
          clients={clients}
          onUpdateClient={handleUpdateClient}
          onDeleteClient={handleDeleteClient}
          onSwapWhatsapp={(idA, idB) => executeSwap(idA, idB, "whatsapp")}
          onSwapSequence={(idA, idB) => executeSwap(idA, idB, "sequence")}
        />

        <section
          id="batch-upload"
          className="scroll-mt-20 grid grid-cols-1 gap-6 lg:grid-cols-3"
        >
          <BatchUploadCard
            mediaType={batchMediaType}
            onMediaTypeChange={handleBatchMediaTypeChange}
            batchDate={batchDate}
            onBatchDateChange={setBatchDate}
            category={batchCategory}
            onCategoryChange={setBatchCategory}
            files={batchFiles}
            onAddFiles={handleAddBatchFiles}
            onRemoveFile={(id) =>
              setBatchFiles((prev) => prev.filter((item) => item.id !== id))
            }
            onClearFiles={() => setBatchFiles([])}
            availableFrames={availableBatchFrames}
            mappedEntries={mappedBatchEntries}
            categoryFrameCounts={categoryFrameCounts}
          />

          <ZipDownloadCard
            mediaType={batchMediaType}
            category={batchCategory}
            batchDate={batchDate}
            mappedEntries={mappedBatchEntries}
            availableFrameCount={availableBatchFrames.length}
            onBatchComplete={() => {
              void fetchWorkspaceData()
                .then((data) => {
                  setClients(data.clients);
                  setStories(data.stories);
                })
                .catch(() => undefined);
            }}
          />
        </section>

        <StoryComposerCard
          stories={stories}
          onAddStory={handleAddStory}
          onDeleteStory={handleDeleteStory}
        />
      </main>
    </div>
  );
}
