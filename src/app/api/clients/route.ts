import { type NextRequest, NextResponse } from "next/server";
import type sharp from "sharp";
import {
  formatDimensionError,
  isExactRequiredDimensions,
} from "@/lib/media-spec";
import { connectToDatabase } from "@/lib/mongodb";
import { loadServerPackage } from "@/lib/server-require";
import {
  ensureStorageDirs,
  saveFileToStorage,
  toStorageUrl,
} from "@/lib/storage";
import {
  ClientFrameModel,
  formatGlobalId,
  formatSeparateId,
  isValidCategory,
  serializeClientFrame,
} from "@/models/ClientFrame";
import { ClientAssetModel } from "@/models/ClientAsset";
import { getNextSequence } from "@/models/Counter";
import type { Category } from "@/types";

const sharpFn = loadServerPackage<typeof sharp>("sharp");

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getStringField(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

async function validatePngFrameBuffer(
  file: File,
  label: string
): Promise<Buffer> {
  const buffer = Buffer.from(await file.arrayBuffer());
  const image = sharpFn(buffer).rotate();
  const metadata = await image.metadata();
  if (!isExactRequiredDimensions(metadata.width, metadata.height)) {
    throw new Error(formatDimensionError(label, metadata.width, metadata.height));
  }
  return metadata.format === "png" ? buffer : await image.png().toBuffer();
}

async function saveUploadedFrame(
  buffer: Buffer,
  category: Category,
  separateId: string,
  slot: "post" | "reel"
): Promise<string> {
  const filename = `${separateId.toLowerCase()}-${slot}-${Date.now()}.png`;
  const relativePath = await saveFileToStorage(
    buffer,
    `frames/${category}`,
    filename
  );
  return toStorageUrl(relativePath);
}

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();

    const searchParams = request.nextUrl.searchParams;
    const categoryParam = searchParams.get("category")?.trim() ?? "";
    const searchParam = searchParams.get("search")?.trim() ?? "";

    const filter: Record<string, unknown> = {};

    if (categoryParam) {
      if (!isValidCategory(categoryParam)) {
        return NextResponse.json(
          { error: `Invalid category "${categoryParam}".` },
          { status: 400 }
        );
      }
      filter.category = categoryParam;
    }

    if (searchParam) {
      const regex = new RegExp(escapeRegex(searchParam), "i");
      filter.$or = [
        { companyName: regex },
        { personName: regex },
        { whatsappNo: regex },
        { globalId: regex },
        { separateId: regex },
      ];
    }

    const docs = await ClientFrameModel.find(filter)
      .sort({ separateId: 1 })
      .collation({ locale: "en_US", numericOrdering: true })
      .lean();

    const clientIds = docs.map((doc) => doc._id);
    const countsAgg =
      clientIds.length > 0
        ? await ClientAssetModel.aggregate<{ _id: unknown; count: number }>([
            { $match: { clientId: { $in: clientIds } } },
            { $group: { _id: "$clientId", count: { $sum: 1 } } },
          ])
        : [];

    const countByClientId = new Map<string, number>(
      countsAgg.map((row) => [String(row._id), row.count])
    );

    return NextResponse.json({
      clients: docs.map((doc) =>
        serializeClientFrame(doc, countByClientId.get(String(doc._id)) ?? 0)
      ),
    });
  } catch (error) {
    console.error("GET /api/clients error:", error);
    return NextResponse.json(
      { error: "Failed to fetch client frames." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();

    const companyName = getStringField(formData, "companyName");
    const personName = getStringField(formData, "personName");
    const whatsappNo = getStringField(formData, "whatsappNo");
    const startDate = getStringField(formData, "startDate");
    const endDate = getStringField(formData, "endDate");
    const categoryRaw = getStringField(formData, "category");

    const postFrameEntry = formData.get("postFrame");
    const reelFrameEntry = formData.get("reelFrame");

    if (
      !companyName ||
      !personName ||
      !whatsappNo ||
      !startDate ||
      !endDate ||
      !categoryRaw
    ) {
      return NextResponse.json(
        {
          error:
            "companyName, personName, whatsappNo, startDate, endDate, and category are required.",
        },
        { status: 400 }
      );
    }

    if (!isValidCategory(categoryRaw)) {
      return NextResponse.json(
        { error: `Invalid category "${categoryRaw}".` },
        { status: 400 }
      );
    }

    if (endDate < startDate) {
      return NextResponse.json(
        { error: "endDate cannot be earlier than startDate." },
        { status: 400 }
      );
    }

    if (!(postFrameEntry instanceof File) || postFrameEntry.size === 0) {
      return NextResponse.json(
        { error: "postFrame PNG file is required." },
        { status: 400 }
      );
    }

    let postBuffer: Buffer;
    let reelBuffer: Buffer | null = null;
    try {
      postBuffer = await validatePngFrameBuffer(postFrameEntry, "Post Frame");
      if (reelFrameEntry instanceof File && reelFrameEntry.size > 0) {
        reelBuffer = await validatePngFrameBuffer(reelFrameEntry, "Reel Frame");
      }
    } catch (dimError) {
      return NextResponse.json(
        {
          error:
            dimError instanceof Error
              ? dimError.message
              : "Invalid frame dimensions.",
        },
        { status: 400 }
      );
    }

    await connectToDatabase();
    await ensureStorageDirs();

    const [globalSeq, separateSeq] = await Promise.all([
      getNextSequence("global_id"),
      getNextSequence(`separate_${categoryRaw}`),
    ]);

    const globalId = formatGlobalId(globalSeq);
    const separateId = formatSeparateId(categoryRaw, separateSeq);

    const postFrameUrl = await saveUploadedFrame(
      postBuffer,
      categoryRaw,
      separateId,
      "post"
    );

    let reelFrameUrl: string | undefined;
    if (reelBuffer) {
      reelFrameUrl = await saveUploadedFrame(
        reelBuffer,
        categoryRaw,
        separateId,
        "reel"
      );
    }

    const created = await ClientFrameModel.create({
      globalId,
      separateId,
      category: categoryRaw,
      companyName,
      personName,
      whatsappNo,
      startDate,
      endDate,
      postFrameUrl,
      ...(reelFrameUrl ? { reelFrameUrl } : {}),
    });

    return NextResponse.json(
      { client: serializeClientFrame(created.toObject(), 0) },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/clients error:", error);
    return NextResponse.json(
      { error: "Failed to create client frame." },
      { status: 500 }
    );
  }
}
