import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { type NextRequest, NextResponse } from "next/server";
import { getContentType, statStorageFile } from "@/lib/storage";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path: pathSegments } = await params;
    if (!pathSegments || pathSegments.length === 0) {
      return NextResponse.json(
        { error: "Storage path is required." },
        { status: 400 }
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
          { status: 404 }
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
        return NextResponse.json({ error: "File not found." }, { status: 404 });
      }
      return NextResponse.json(
        { error: "Invalid storage path." },
        { status: 400 }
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
      { status: 500 }
    );
  }
}
