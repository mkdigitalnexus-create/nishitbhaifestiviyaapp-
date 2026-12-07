import type { Model, Types } from "mongoose";
import { mongoose } from "@/lib/mongodb";
import type { StoryItem, StoryOption } from "@/types";

const { Schema } = mongoose;

export const VALID_STORY_OPTIONS: readonly StoryOption[] = [
  "All",
  "Last 7 Days",
  "Questions",
  "BirthDay",
  "Poll",
] as const;

export interface StoryDocument {
  _id: Types.ObjectId;
  option: StoryOption;
  mediaUrl: string;
  storyText: string;
  createdAt: Date;
  updatedAt: Date;
}

const StorySchema = new Schema<StoryDocument>(
  {
    option: {
      type: String,
      enum: VALID_STORY_OPTIONS,
      required: true,
      default: "All",
    },
    mediaUrl: { type: String, required: false, default: "" },
    storyText: { type: String, required: true, trim: true },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

StorySchema.index({ createdAt: -1 });

export const StoryModel: Model<StoryDocument> =
  (mongoose.models.Story as Model<StoryDocument> | undefined) ||
  mongoose.model<StoryDocument>("Story", StorySchema);

export function isValidStoryOption(value: string): value is StoryOption {
  return VALID_STORY_OPTIONS.includes(value as StoryOption);
}

export function serializeStory(
  doc:
    | StoryDocument
    | (Omit<StoryDocument, "createdAt" | "updatedAt"> & {
        createdAt?: Date | string;
      })
): StoryItem {
  const createdAtValue =
    doc.createdAt instanceof Date
      ? doc.createdAt.toISOString()
      : typeof doc.createdAt === "string"
        ? doc.createdAt
        : new Date().toISOString();

  return {
    id: String(doc._id),
    option: doc.option,
    mediaUrl: doc.mediaUrl ?? "",
    storyText: doc.storyText,
    createdAt: createdAtValue,
  };
}
