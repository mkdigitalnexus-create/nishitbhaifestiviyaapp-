import { type NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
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

    return NextResponse.json({
      jobId: job.jobId,
      status: job.status,
      processedCount: job.processedCount,
      totalCount: job.totalCount,
      zipName: job.zipName,
      ...(job.errorMessage ? { errorMessage: job.errorMessage } : {}),
    });
  } catch (error) {
    console.error("GET /api/batch/status/[jobId] error:", error);
    return NextResponse.json(
      { error: "Failed to fetch batch job status." },
      { status: 500 }
    );
  }
}
