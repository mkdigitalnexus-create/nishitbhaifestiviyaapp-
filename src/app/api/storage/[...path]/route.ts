import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { type NextRequest, NextResponse } from "next/server";
import {
  MOBILE_CORS_HEADERS,
  mobileOptionsResponse,
} from "@/lib/mobile-customer";
import { getContentType, statStorageFile } from "@/lib/storage";

const STORAGE_CORS_HEADERS: Record<string, string> = {
  ...MOBILE_CORS_HEADERS,
  "Access-Control-Expose-Headers": "Content-Length, Content-Range, Content-Type",
};

export function OPTIONS() {
  return mobileOptionsResponse();
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path: pathSegments } = await params;
    if (!pathSegments || pathSegments.length === 0) {
      return NextResponse.json(
        { error: "Storage path is required." },
        { status: 400, headers: STORAGE_CORS_HEADERS }
      );
    }

    const relativePath = pathSegments.join("/");

    let targetFile: string;
    let fileSize: number;
    try {
      const result = await statStorageFile(relativePath);
      if (!result.fileStat.isFile()) {
        return NextResponse.json(
          { error: "Requested path is not a file." },
          { status: 404, headers: STORAGE_CORS_HEADERS }
        );
      }
      targetFile = result.targetFile;
      fileSize = result.fileStat.size;
    } catch (error) {
      if (
        error instanceof Error &&
        "code" in error &&
        (error as NodeJS.ErrnoException).code === "ENOENT"
      ) {
        return NextResponse.json(
          { error: "File not found." },
          { status: 404, headers: STORAGE_CORS_HEADERS }
        );
      }
      return NextResponse.json(
        { error: "Invalid storage path." },
        { status: 400, headers: STORAGE_CORS_HEADERS }
      );
    }

    const contentType = getContentType(targetFile);
    const rangeHeader = request.headers.get("range");

    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (match) {
        const start = match[1] ? Number.parseInt(match[1], 10) : 0;
        const end = match[2]
          ? Math.min(Number.parseInt(match[2], 10), fileSize - 1)
          : fileSize - 1;

        if (start >= fileSize || end < start) {
          return new NextResponse(null, {
            status: 416,
            headers: {
              ...STORAGE_CORS_HEADERS,
              "Content-Range": `bytes */${fileSize}`,
            },
          });
        }

        const chunkSize = end - start + 1;
        const nodeStream = createReadStream(targetFile, { start, end });
        const webStream = Readable.toWeb(nodeStream) as ReadableStream;

        return new NextResponse(webStream, {
          status: 206,
          headers: {
            ...STORAGE_CORS_HEADERS,
            "Content-Type": contentType,
            "Content-Length": String(chunkSize),
            "Content-Range": `bytes ${start}-${end}/${fileSize}`,
            "Accept-Ranges": "bytes",
            "Cache-Control": "public, max-age=3600",
          },
        });
      }
    }

    const nodeStream = createReadStream(targetFile);
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        ...STORAGE_CORS_HEADERS,
        "Content-Type": contentType,
        "Content-Length": String(fileSize),
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (error) {
    console.error("GET /api/storage/[...path] error:", error);
    return NextResponse.json(
      { error: "Failed to stream file from storage." },
      { status: 500, headers: STORAGE_CORS_HEADERS }
    );
  }
}
