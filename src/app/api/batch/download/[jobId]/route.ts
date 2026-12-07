import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { type NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import { statStorageFile } from "@/lib/storage";
import { BatchJobModel } from "@/models/BatchJob";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ jobId: string }> }
) {
  try {
    const { jobId } = await params;
    if (!jobId) {
      return NextResponse.json(
        { error: "jobId is required." },
        { status: 400 }
      );
    }

    await connectToDatabase();
    const job = await BatchJobModel.findOne({ jobId }).lean();

    if (!job) {
      return NextResponse.json(
        { error: "Batch job not found." },
        { status: 404 }
      );
    }

    if (job.status !== "completed" || !job.zipPath) {
      return NextResponse.json(
        {
          error: `Batch job is currently "${job.status}" and is not ready for download.`,
        },
        { status: 409 }
      );
    }

    let targetFile: string;
    let fileSize: number;
    try {
      const statResult = await statStorageFile(job.zipPath);
      if (!statResult.fileStat.isFile()) {
        return NextResponse.json(
          { error: "Generated ZIP archive was not found on disk." },
          { status: 404 }
        );
      }
      targetFile = statResult.targetFile;
      fileSize = statResult.fileStat.size;
    } catch {
      return NextResponse.json(
        { error: "Generated ZIP archive was not found on disk." },
        { status: 404 }
      );
    }

    const downloadFilename = job.zipName.toLowerCase().endsWith(".zip")
      ? job.zipName
      : `${job.zipName}.zip`;

    const nodeStream = createReadStream(targetFile);
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Length": String(fileSize),
        "Content-Disposition": `attachment; filename="${downloadFilename}"`,
      },
    });
  } catch (error) {
    console.error("GET /api/batch/download/[jobId] error:", error);
    return NextResponse.json(
      { error: "Failed to download batch ZIP archive." },
      { status: 500 }
    );
  }
}
