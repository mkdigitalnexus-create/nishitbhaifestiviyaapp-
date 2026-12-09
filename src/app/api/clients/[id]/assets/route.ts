import { type NextRequest, NextResponse } from "next/server";
import {
  buildCustomerSummary,
  MOBILE_CORS_HEADERS,
  mobileOptionsResponse,
} from "@/lib/mobile-customer";
import { connectToDatabase, mongoose } from "@/lib/mongodb";
import { ClientAssetModel, serializeClientAsset } from "@/models/ClientAsset";
import { ClientFrameModel, serializeClientFrame } from "@/models/ClientFrame";

export function OPTIONS() {
  return mobileOptionsResponse();
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { error: "Invalid client ID." },
        { status: 400, headers: MOBILE_CORS_HEADERS }
      );
    }

    await connectToDatabase();

    const clientDoc = await ClientFrameModel.findById(id).lean();
    if (!clientDoc) {
      return NextResponse.json(
        { error: "Customer not found." },
        { status: 404, headers: MOBILE_CORS_HEADERS }
      );
    }

    const searchParams = request.nextUrl.searchParams;
    const mediaTypeParam = searchParams.get("mediaType")?.trim() ?? "";
    const dateParam = searchParams.get("date")?.trim() ?? "";

    const filter: Record<string, unknown> = { clientId: clientDoc._id };
    if (mediaTypeParam === "post" || mediaTypeParam === "reel") {
      filter.mediaType = mediaTypeParam;
    }
    if (dateParam) {
      filter.batchDate = dateParam;
    }

    const assetDocs = await ClientAssetModel.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    const serializedAssets = assetDocs.map(serializeClientAsset);
    const todayDate = new Date().toISOString().slice(0, 10);
    const summary = buildCustomerSummary(serializedAssets, todayDate);
    const prefix = request.nextUrl.origin.replace(/\/$/, "");

    return NextResponse.json(
      {
        client: serializeClientFrame(clientDoc, serializedAssets.length),
        summary,
        downloadAllZipUrl: `${prefix}/api/clients/${id}/assets/download`,
        assets: serializedAssets.map((asset) => ({
          ...asset,
          previewUrl: `${prefix}${asset.assetUrl}`,
          downloadUrl: `${prefix}/api/clients/${id}/assets/${asset.id}/download`,
        })),
      },
      { status: 200, headers: MOBILE_CORS_HEADERS }
    );
  } catch (error) {
    console.error("GET /api/clients/[id]/assets error:", error);
    return NextResponse.json(
      { error: "Failed to fetch customer assets." },
      { status: 500, headers: MOBILE_CORS_HEADERS }
    );
  }
}
