"use client";

import { ArrowLeftRight, Hash, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ClientFrame } from "@/types";

export interface SwapActionBarProps {
  selectedClients: ClientFrame[];
  onSwapWhatsapp: () => void;
  onSwapSequence: () => void;
  onClear: () => void;
}

export function SwapActionBar({
  selectedClients,
  onSwapWhatsapp,
  onSwapSequence,
  onClear,
}: SwapActionBarProps) {
  if (selectedClients.length !== 2) {
    return null;
  }

  const [first, second] = selectedClients;

  return (
    <div
      role="region"
      aria-label="Swap actions for selected rows"
      className="animate-in fade-in slide-in-from-bottom-4 duration-200 fixed bottom-6 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-3 rounded-full bg-slate-900 px-5 py-3 text-white shadow-xl ring-1 ring-white/10"
    >
      <div className="flex items-center gap-2 text-xs">
        <span className="max-w-36 truncate font-medium text-white">
          {first.companyName}
        </span>
        <span className="hidden font-mono tabular-nums text-slate-400 sm:inline">
          ({first.whatsappNo})
        </span>
        <span className="text-slate-400" aria-hidden="true">
          ↔
        </span>
        <span className="max-w-36 truncate font-medium text-white">
          {second.companyName}
        </span>
        <span className="hidden font-mono tabular-nums text-slate-400 sm:inline">
          ({second.whatsappNo})
        </span>
      </div>

      <div className="h-4 w-px bg-slate-700 hidden sm:block" aria-hidden="true" />

      <div className="flex items-center gap-2">
        <Button
          type="button"
          size="sm"
          onClick={onSwapWhatsapp}
          className="h-8 rounded-full bg-white px-3 text-xs font-medium text-slate-900 hover:bg-slate-100"
        >
          <ArrowLeftRight className="size-3.5" aria-hidden="true" />
          <span>Swap WhatsApp Numbers</span>
        </Button>

        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={onSwapSequence}
          className="h-8 rounded-full bg-slate-800 px-3 text-xs font-medium text-white hover:bg-slate-700"
        >
          <Hash className="size-3.5" aria-hidden="true" />
          <span>Swap Sequence (Sep. ID)</span>
        </Button>

        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          onClick={onClear}
          aria-label="Clear selection"
          className="size-8 rounded-full text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
