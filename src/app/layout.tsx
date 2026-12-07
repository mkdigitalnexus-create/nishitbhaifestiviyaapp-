import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { cn } from "@/lib/utils";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "FrameFlow Studio",
  description:
    "Client frame management, batch media rendering, and story template workspace.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={cn(
        "h-full antialiased",
        inter.variable,
        jetbrainsMono.variable
      )}
    >
      <body className="min-h-full flex flex-col bg-[#F8FAFC] font-sans text-slate-900">
        {children}
        <Toaster
          position="bottom-right"
          richColors
          toastOptions={{
            className:
              "rounded-xl border border-slate-200/80 bg-white text-slate-900 shadow-xs",
          }}
        />
      </body>
    </html>
  );
}
