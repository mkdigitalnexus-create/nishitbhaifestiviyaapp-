import { type NextRequest, NextResponse } from "next/server";
import { connectToDatabase, mongoose } from "@/lib/mongodb";
import { deleteFileFromStorage, fromStorageUrl } from "@/lib/storage";
import { StoryModel } from "@/models/Story";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid story ID." }, { status: 400 });
    }

    await connectToDatabase();
    const deleted = await StoryModel.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: "Story not found." }, { status: 404 });
    }

    if (deleted.mediaUrl) {
      const relPath = fromStorageUrl(deleted.mediaUrl);
      if (relPath) {
        await deleteFileFromStorage(relPath);
      }
    }

    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    console.error("DELETE /api/stories/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete story." },
      { status: 500 }
    );
  }
}
