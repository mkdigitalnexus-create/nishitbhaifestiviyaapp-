import type { Model, Types } from "mongoose";
import { mongoose } from "@/lib/mongodb";

const { Schema } = mongoose;

export interface StoredFileDocument {
  _id: Types.ObjectId;
  path: string;
  contentType: string;
  size: number;
  data: Buffer;
  createdAt: Date;
  updatedAt: Date;
}

const StoredFileSchema = new Schema<StoredFileDocument>(
  {
    path: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    contentType: {
      type: String,
      required: true,
      default: "application/octet-stream",
    },
    size: {
      type: Number,
      required: true,
    },
    data: {
      type: Buffer,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export const StoredFileModel: Model<StoredFileDocument> =
  (mongoose.models.StoredFile as Model<StoredFileDocument> | undefined) ||
  mongoose.model<StoredFileDocument>("StoredFile", StoredFileSchema);
