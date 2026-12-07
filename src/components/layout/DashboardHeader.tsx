import { Layers, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface DashboardHeaderProps {
  clientCount?: number;
  frameCount?: number;
  newEntryHref?: string;
  batchUploadHref?: string;
}

export function DashboardHeader({
  clientCount = 0,
  frameCount = 0,
  newEntryHref = "#new-entry",
  batchUploadHref = "#batch-upload",
}: DashboardHeaderProps) {
  return (
    <header className="sticky top-0 z-40 h-16 border-b border-slate-200 bg-white/80 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-900 text-white shadow-xs">
            <Layers className="size-4" aria-hidden="true" />
          </div>
          <div className="flex min-w-0 items-center gap-2.5">
            <h1 className="truncate text-base font-semibold tracking-tight text-slate-900">
              FrameFlow Studio
            </h1>
            <div className="hidden items-center gap-1.5 sm:flex">
              <Badge
                variant="outline"
                className="h-6 rounded-md border-slate-200/80 bg-white px-2 text-xs font-medium text-slate-600 shadow-xs"
              >
                <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {clientCount}
                </span>
                <span>Clients</span>
              </Badge>
              <Badge
                variant="outline"
                className="h-6 rounded-md border-slate-200/80 bg-slate-50/80 px-2 text-xs font-medium text-slate-600 shadow-xs"
              >
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {frameCount}
                </span>
                <span>Frames</span>
              </Badge>
            </div>
          </div>
        </div>

        <nav aria-label="Quick actions" className="flex shrink-0 items-center gap-2">
          <a
            href={batchUploadHref}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "rounded-lg border-slate-200/80 bg-white text-slate-700 shadow-xs hover:bg-slate-50 hover:text-slate-900"
            )}
          >
            <Upload className="size-3.5" aria-hidden="true" />
            <span>Batch Upload</span>
          </a>
          <a
            href={newEntryHref}
            className={cn(
              buttonVariants({ variant: "default", size: "sm" }),
              "rounded-lg bg-slate-900 text-white shadow-xs hover:bg-slate-800"
            )}
          >
            <span>+ New Entry</span>
          </a>
        </nav>
      </div>
    </header>
  );
}
