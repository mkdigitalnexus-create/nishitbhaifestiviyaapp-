import { NextResponse } from "next/server";
import { connectToDatabase, mongoose } from "@/lib/mongodb";
import { ClientAssetModel, serializeClientAsset } from "@/models/ClientAsset";
import {
  ClientFrameModel,
  type ClientFrameDocument,
  serializeClientFrame,
} from "@/models/ClientFrame";
import { serializeStory, StoryModel } from "@/models/Story";

export const MOBILE_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export function mobileOptionsResponse() {
  return new NextResponse(null, {
    status: 204,
    headers: MOBILE_CORS_HEADERS,
  });
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function findCustomerByIdentifier(
  rawIdentifier: string
): Promise<ClientFrameDocument | null> {
  const identifier = rawIdentifier.trim();
  if (!identifier) return null;

  if (mongoose.Types.ObjectId.isValid(identifier)) {
    const byId = await ClientFrameModel.findById(identifier).lean();
    if (byId) return byId;
  }

  const upperCode = identifier.toUpperCase();
  const byCode = await ClientFrameModel.findOne({
    $or: [{ globalId: upperCode }, { separateId: upperCode }],
  }).lean();
  if (byCode) return byCode;

  const digits = identifier.replace(/\D/g, "");
  if (digits.length >= 10) {
    const lastTen = digits.slice(-10);
    const spacedPattern = `${lastTen.slice(0, 5)}\\s*${lastTen.slice(5)}`;
    const byPhone = await ClientFrameModel.findOne({
      whatsappNo: { $regex: new RegExp(`${spacedPattern}$`) },
    }).lean();
    if (byPhone) return byPhone;
  }

  const byExactCompany = await ClientFrameModel.findOne({
    companyName: new RegExp(`^${escapeRegex(identifier)}$`, "i"),
  }).lean();
  return byExactCompany;
}

export function buildCustomerSummary(
  assets: ReturnType<typeof serializeClientAsset>[],
  todayDate: string
) {
  const activeDate = assets[0]?.batchDate || todayDate;
  const todayCount = assets.filter((a) => a.batchDate === activeDate).length;
  const totalAssets = assets.length;
  const lastUpdatedAt = assets[0]?.createdAt ?? null;

  let notificationText = "No creative assets assigned for today yet.";
  if (todayCount === 1) {
    notificationText = `Your 1 asset for ${activeDate} is ready to download.`;
  } else if (todayCount > 1) {
    notificationText = `Your ${todayCount} assets for ${activeDate} are ready to download.`;
  }

  return {
    batchDate: activeDate,
    todayCount,
    totalAssets,
    hasNewAssets: todayCount > 0,
    notificationText,
    lastUpdatedAt,
  };
}

export async function buildMobileCustomerResponse(
  rawIdentifier: string,
  origin?: string
) {
  await connectToDatabase();

  const customerDoc = await findCustomerByIdentifier(rawIdentifier);
  if (!customerDoc) {
    return NextResponse.json(
      {
        error:
          "Customer not found. Pass a valid id, globalId (e.g. FF-001), separateId (e.g. BLK-01), or WhatsApp number.",
      },
      { status: 404, headers: MOBILE_CORS_HEADERS }
    );
  }

  const [assetDocs, storyDocs] = await Promise.all([
    ClientAssetModel.find({ clientId: customerDoc._id })
      .sort({ createdAt: -1 })
      .lean(),
    StoryModel.find({}).sort({ createdAt: -1 }).limit(20).lean(),
  ]);

  const serializedAssets = assetDocs.map(serializeClientAsset);
  const serializedCustomer = serializeClientFrame(
    customerDoc,
    serializedAssets.length
  );
  const todayDate = new Date().toISOString().slice(0, 10);
  const summary = buildCustomerSummary(serializedAssets, todayDate);

  const prefix = origin ? origin.replace(/\/$/, "") : "";
  const downloadAllZipUrl = `${prefix}/api/clients/${serializedCustomer.id}/assets/download`;

  return NextResponse.json(
    {
      customer: serializedCustomer,
      summary,
      downloadAllZipUrl,
      assets: serializedAssets.map((asset) => ({
        ...asset,
        previewUrl: `${prefix}${asset.assetUrl}`,
        downloadUrl: `${prefix}/api/clients/${serializedCustomer.id}/assets/${asset.id}/download`,
      })),
      stories: storyDocs.map((story) => {
        const s = serializeStory(story);
        return {
          ...s,
          mediaUrl: s.mediaUrl ? `${prefix}${s.mediaUrl}` : "",
        };
      }),
    },
    { status: 200, headers: MOBILE_CORS_HEADERS }
  );
}
