import { type NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import {
  ensureStorageDirs,
  saveFileToStorage,
  toStorageUrl,
} from "@/lib/storage";
import {
  isValidStoryOption,
  serializeStory,
  StoryModel,
} from "@/models/Story";

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();

    const optionParam = request.nextUrl.searchParams.get("option")?.trim() ?? "";
    const filter: Record<string, unknown> = {};

    if (optionParam && optionParam !== "All") {
      if (!isValidStoryOption(optionParam)) {
        return NextResponse.json(
          { error: `Invalid story option "${optionParam}".` },
          { status: 400 }
        );
      }
      filter.option = optionParam;
    }

    const docs = await StoryModel.find(filter)
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return NextResponse.json({
      stories: docs.map(serializeStory),
    });
  } catch (error) {
    console.error("GET /api/stories error:", error);
    return NextResponse.json(
      { error: "Failed to fetch stories." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();

    const optionRaw = String(formData.get("option") ?? "All").trim();
    const storyText = String(formData.get("storyText") ?? "").trim();
    const mediaEntry = formData.get("media") ?? formData.get("file");

    if (!isValidStoryOption(optionRaw)) {
      return NextResponse.json(
        { error: `Invalid story option "${optionRaw}".` },
        { status: 400 }
      );
    }

    if (!storyText) {
      return NextResponse.json(
        { error: "storyText is required." },
        { status: 400 }
      );
    }

    await connectToDatabase();
    await ensureStorageDirs();

    let mediaUrl = "";
    if (mediaEntry instanceof File && mediaEntry.size > 0) {
      const buffer = Buffer.from(await mediaEntry.arrayBuffer());
      const filename = `story-${Date.now()}-${mediaEntry.name}`;
      const relativePath = await saveFileToStorage(buffer, "stories", filename);
      mediaUrl = toStorageUrl(relativePath);
    }

    const created = await StoryModel.create({
      option: optionRaw,
      mediaUrl,
      storyText,
    });

    return NextResponse.json(
      { story: serializeStory(created.toObject()) },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/stories error:", error);
    return NextResponse.json(
      { error: "Failed to save story." },
      { status: 500 }
    );
  }
}
