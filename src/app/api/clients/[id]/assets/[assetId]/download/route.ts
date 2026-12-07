import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { type NextRequest, NextResponse } from "next/server";
import { connectToDatabase, mongoose } from "@/lib/mongodb";
import { fromStorageUrl, getContentType, statStorageFile } from "@/lib/storage";
import { ClientAssetModel } from "@/models/ClientAsset";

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
      return NextResponse.json({ error: "Invalid ID." }, { status: 400 });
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
        { status: 404 }
      );
    }

    const relPath = fromStorageUrl(asset.assetUrl);
    if (!relPath) {
      return NextResponse.json(
        { error: "Invalid asset storage path." },
        { status: 404 }
      );
    }

    const { targetFile, fileStat } = await statStorageFile(relPath);
    if (!fileStat.isFile()) {
      return NextResponse.json(
        { error: "Asset file not found on disk." },
        { status: 404 }
      );
    }

    const nodeStream = createReadStream(targetFile);
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        "Content-Type": getContentType(targetFile),
        "Content-Length": String(fileStat.size),
        "Content-Disposition": `attachment; filename="${asset.outputFilename}"`,
      },
    });
  } catch (error) {
    console.error("GET /api/clients/[id]/assets/[assetId]/download error:", error);
    return NextResponse.json(
      { error: "Failed to download asset." },
      { status: 500 }
    );
  }
}
