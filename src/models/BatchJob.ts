import type { Model, Types } from "mongoose";
import { mongoose } from "@/lib/mongodb";
import type { BatchMediaType, Category } from "@/types";

const { Schema } = mongoose;

export type BatchJobStatus = "processing" | "completed" | "failed";

export interface BatchJobDocument {
  _id: Types.ObjectId;
  jobId: string;
  mediaType: BatchMediaType;
  category: Category;
  date: string;
  zipName: string;
  status: BatchJobStatus;
  processedCount: number;
  totalCount: number;
  zipPath?: string;
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
}

const BatchJobSchema = new Schema<BatchJobDocument>(
  {
    jobId: { type: String, required: true, unique: true, index: true },
    mediaType: {
      type: String,
      enum: ["post", "reel"],
      required: true,
    },
    category: {
      type: String,
      enum: ["black", "white", "politics", "gujarati"],
      required: true,
    },
    date: { type: String, required: false, default: "" },
    zipName: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["processing", "completed", "failed"],
      required: true,
      default: "processing",
    },
    processedCount: { type: Number, required: true, default: 0 },
    totalCount: { type: Number, required: true },
    zipPath: { type: String, required: false },
    errorMessage: { type: String, required: false },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export const BatchJobModel: Model<BatchJobDocument> =
  (mongoose.models.BatchJob as Model<BatchJobDocument> | undefined) ||
  mongoose.model<BatchJobDocument>("BatchJob", BatchJobSchema);
