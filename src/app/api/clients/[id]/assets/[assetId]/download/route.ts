import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { type NextRequest, NextResponse } from "next/server";
import {
  MOBILE_CORS_HEADERS,
  mobileOptionsResponse,
} from "@/lib/mobile-customer";
import { connectToDatabase, mongoose } from "@/lib/mongodb";
import { fromStorageUrl, getContentType, statStorageFile } from "@/lib/storage";
import { ClientAssetModel } from "@/models/ClientAsset";

const DOWNLOAD_CORS_HEADERS: Record<string, string> = {
  ...MOBILE_CORS_HEADERS,
  "Access-Control-Expose-Headers": "Content-Disposition, Content-Length",
};

export function OPTIONS() {
  return mobileOptionsResponse();
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; assetId: string }> }
) {
  try {
    const { id, assetId } = await params;
    if (
      !mongoose.Types.ObjectId.isValid(id) ||
      !mongoose.Types.ObjectId.isValid(assetId)
    ) {
      return NextResponse.json(
        { error: "Invalid ID." },
        { status: 400, headers: DOWNLOAD_CORS_HEADERS }
      );
    }

    await connectToDatabase();

    // Enforce strict customer ownership: asset must belong to this clientId.
    const asset = await ClientAssetModel.findOne({
      _id: assetId,
      clientId: id,
    }).lean();

    if (!asset) {
      return NextResponse.json(
        { error: "Asset not found for this customer." },
        { status: 404, headers: DOWNLOAD_CORS_HEADERS }
      );
    }

    const relPath = fromStorageUrl(asset.assetUrl);
    if (!relPath) {
      return NextResponse.json(
        { error: "Invalid asset storage path." },
        { status: 404, headers: DOWNLOAD_CORS_HEADERS }
      );
    }

    let targetFile: string;
    let fileSize: number;
    try {
      const result = await statStorageFile(relPath);
      if (!result.fileStat.isFile()) {
        return NextResponse.json(
          { error: "Asset file not found." },
          { status: 404, headers: DOWNLOAD_CORS_HEADERS }
        );
      }
      targetFile = result.targetFile;
      fileSize = result.fileStat.size;
    } catch (statError) {
      if (
        statError instanceof Error &&
        "code" in statError &&
        (statError as NodeJS.ErrnoException).code === "ENOENT"
      ) {
        return NextResponse.json(
          { error: "Asset file not found." },
          { status: 404, headers: DOWNLOAD_CORS_HEADERS }
        );
      }
      throw statError;
    }

    const nodeStream = createReadStream(targetFile);
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        ...DOWNLOAD_CORS_HEADERS,
        "Content-Type": getContentType(targetFile),
        "Content-Length": String(fileSize),
        "Content-Disposition": `attachment; filename="${asset.outputFilename}"`,
      },
    });
  } catch (error) {
    console.error("GET /api/clients/[id]/assets/[assetId]/download error:", error);
    return NextResponse.json(
      { error: "Failed to download asset." },
      { status: 500, headers: DOWNLOAD_CORS_HEADERS }
    );
  }
}
