import type { Model, Types } from "mongoose";
import { mongoose } from "@/lib/mongodb";
import type { BatchMediaType, Category, ClientAsset } from "@/types";

const { Schema } = mongoose;

export interface ClientAssetDocument {
  _id: Types.ObjectId;
  clientId: Types.ObjectId;
  jobId: string;
  mediaType: BatchMediaType;
  category: Category;
  batchDate: string;
  sourceFilename: string;
  outputFilename: string;
  assetUrl: string;
  width: number;
  height: number;
  fileSize: number;
  createdAt: Date;
  updatedAt: Date;
}

const ClientAssetSchema = new Schema<ClientAssetDocument>(
  {
    clientId: {
      type: Schema.Types.ObjectId,
      ref: "ClientFrame",
      required: true,
      index: true,
    },
    jobId: { type: String, required: true, index: true },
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
    batchDate: { type: String, required: false, default: "" },
    sourceFilename: { type: String, required: true, trim: true },
    outputFilename: { type: String, required: true, trim: true },
    assetUrl: { type: String, required: true, trim: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    fileSize: { type: Number, required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

ClientAssetSchema.index({ clientId: 1, createdAt: -1 });

export const ClientAssetModel: Model<ClientAssetDocument> =
  (mongoose.models.ClientAsset as Model<ClientAssetDocument> | undefined) ||
  mongoose.model<ClientAssetDocument>("ClientAsset", ClientAssetSchema);

export function serializeClientAsset(
  doc:
    | ClientAssetDocument
    | (Omit<ClientAssetDocument, "createdAt" | "updatedAt"> & {
        createdAt?: Date | string;
      })
): ClientAsset {
  const createdAtValue =
    doc.createdAt instanceof Date
      ? doc.createdAt.toISOString()
      : typeof doc.createdAt === "string"
        ? doc.createdAt
        : new Date().toISOString();

  return {
    id: String(doc._id),
    clientId: String(doc.clientId),
    jobId: doc.jobId,
    mediaType: doc.mediaType,
    category: doc.category,
    batchDate: doc.batchDate ?? "",
    sourceFilename: doc.sourceFilename,
    outputFilename: doc.outputFilename,
    assetUrl: doc.assetUrl,
    width: doc.width,
    height: doc.height,
    fileSize: doc.fileSize,
    createdAt: createdAtValue,
  };
}
