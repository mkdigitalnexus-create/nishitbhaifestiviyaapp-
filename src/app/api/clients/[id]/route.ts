import { type NextRequest, NextResponse } from "next/server";
import type sharp from "sharp";
import {
  formatDimensionError,
  isExactRequiredDimensions,
} from "@/lib/media-spec";
import { connectToDatabase, mongoose } from "@/lib/mongodb";
import { loadServerPackage } from "@/lib/server-require";
import {
  deleteFileFromStorage,
  ensureStorageDirs,
  fromStorageUrl,
  removeStorageDir,
  saveFileToStorage,
  toStorageUrl,
} from "@/lib/storage";
import { ClientAssetModel } from "@/models/ClientAsset";
import {
  ClientFrameModel,
  formatSeparateId,
  isValidCategory,
  serializeClientFrame,
} from "@/models/ClientFrame";
import { getNextSequence } from "@/models/Counter";
import type { Category } from "@/types";

const sharpFn = loadServerPackage<typeof sharp>("sharp");

async function removeStoredAsset(urlOrPath: string | undefined) {
  if (!urlOrPath) return;
  const relativePath = fromStorageUrl(urlOrPath);
  if (relativePath) {
    await deleteFileFromStorage(relativePath);
  }
}

async function validateAndReadFrame(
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

async function saveFrameReplacement(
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

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { error: "Invalid client ID." },
        { status: 400 }
      );
    }

    await connectToDatabase();
    const existing = await ClientFrameModel.findById(id);
    if (!existing) {
      return NextResponse.json(
        { error: "Client frame not found." },
        { status: 404 }
      );
    }

    const contentType = request.headers.get("content-type") ?? "";
    let companyName: string | undefined;
    let personName: string | undefined;
    let whatsappNo: string | undefined;
    let startDate: string | undefined;
    let endDate: string | undefined;
    let category: string | undefined;
    let postFrameFile: File | null = null;
    let reelFrameFile: File | null = null;
    let removeReelFrame = false;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const getText = (key: string) => {
        const value = formData.get(key);
        return typeof value === "string" ? value.trim() : undefined;
      };

      companyName = getText("companyName");
      personName = getText("personName");
      whatsappNo = getText("whatsappNo");
      startDate = getText("startDate");
      endDate = getText("endDate");
      category = getText("category");
      removeReelFrame = getText("removeReelFrame") === "true";

      const postEntry = formData.get("postFrame");
      const reelEntry = formData.get("reelFrame");
      if (postEntry instanceof File && postEntry.size > 0) {
        postFrameFile = postEntry;
      }
      if (reelEntry instanceof File && reelEntry.size > 0) {
        reelFrameFile = reelEntry;
      }
    } else {
      const body = (await request.json()) as Record<string, unknown>;
      if (typeof body.companyName === "string") {
        companyName = body.companyName.trim();
      }
      if (typeof body.personName === "string") {
        personName = body.personName.trim();
      }
      if (typeof body.whatsappNo === "string") {
        whatsappNo = body.whatsappNo.trim();
      }
      if (typeof body.startDate === "string") {
        startDate = body.startDate.trim();
      }
      if (typeof body.endDate === "string") {
        endDate = body.endDate.trim();
      }
      if (typeof body.category === "string") {
        category = body.category.trim();
      }
      if (body.removeReelFrame === true || body.reelFrameUrl === null) {
        removeReelFrame = true;
      }
    }

    let targetCategory: Category = existing.category;
    if (category !== undefined) {
      if (!isValidCategory(category)) {
        return NextResponse.json(
          { error: `Invalid category "${category}".` },
          { status: 400 }
        );
      }
      targetCategory = category;
    }

    const nextStartDate = startDate ?? existing.startDate;
    const nextEndDate = endDate ?? existing.endDate;
    if (nextEndDate < nextStartDate) {
      return NextResponse.json(
        { error: "endDate cannot be earlier than startDate." },
        { status: 400 }
      );
    }

    if (companyName !== undefined && !companyName) {
      return NextResponse.json(
        { error: "companyName cannot be empty." },
        { status: 400 }
      );
    }
    if (personName !== undefined && !personName) {
      return NextResponse.json(
        { error: "personName cannot be empty." },
        { status: 400 }
      );
    }
    if (whatsappNo !== undefined && !whatsappNo) {
      return NextResponse.json(
        { error: "whatsappNo cannot be empty." },
        { status: 400 }
      );
    }

    let postBuffer: Buffer | null = null;
    let reelBuffer: Buffer | null = null;
    try {
      if (postFrameFile) {
        postBuffer = await validateAndReadFrame(postFrameFile, "Post Frame");
      }
      if (reelFrameFile) {
        reelBuffer = await validateAndReadFrame(reelFrameFile, "Reel Frame");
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

    if (targetCategory !== existing.category) {
      const nextSeq = await getNextSequence(`separate_${targetCategory}`);
      existing.category = targetCategory;
      existing.separateId = formatSeparateId(targetCategory, nextSeq);
    }

    if (companyName !== undefined) existing.companyName = companyName;
    if (personName !== undefined) existing.personName = personName;
    if (whatsappNo !== undefined) existing.whatsappNo = whatsappNo;
    if (startDate !== undefined) existing.startDate = startDate;
    if (endDate !== undefined) existing.endDate = endDate;

    if (postBuffer || reelBuffer) {
      await ensureStorageDirs();
    }

    if (postBuffer) {
      const previousUrl = existing.postFrameUrl;
      existing.postFrameUrl = await saveFrameReplacement(
        postBuffer,
        targetCategory,
        existing.separateId,
        "post"
      );
      await removeStoredAsset(previousUrl);
    }

    if (reelBuffer) {
      const previousReelUrl = existing.reelFrameUrl;
      existing.reelFrameUrl = await saveFrameReplacement(
        reelBuffer,
        targetCategory,
        existing.separateId,
        "reel"
      );
      await removeStoredAsset(previousReelUrl);
    } else if (removeReelFrame && existing.reelFrameUrl) {
      const previousReelUrl = existing.reelFrameUrl;
      existing.reelFrameUrl = undefined;
      await removeStoredAsset(previousReelUrl);
    }

    await existing.save();

    return NextResponse.json({
      client: serializeClientFrame(existing.toObject()),
    });
  } catch (error) {
    console.error("PATCH /api/clients/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update client frame." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { error: "Invalid client ID." },
        { status: 400 }
      );
    }

    await connectToDatabase();
    const deleted = await ClientFrameModel.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json(
        { error: "Client frame not found." },
        { status: 404 }
      );
    }

    await ClientAssetModel.deleteMany({ clientId: id });

    await Promise.all([
      removeStoredAsset(deleted.postFrameUrl),
      removeStoredAsset(deleted.reelFrameUrl),
      removeStorageDir(`assets/${id}`).catch(() => undefined),
    ]);

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    console.error("DELETE /api/clients/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete client frame." },
      { status: 500 }
    );
  }
}
