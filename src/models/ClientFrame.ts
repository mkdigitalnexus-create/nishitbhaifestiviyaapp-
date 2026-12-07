import type { Model, Types } from "mongoose";
import { mongoose } from "@/lib/mongodb";
import type { Category, ClientFrame } from "@/types";

const { Schema } = mongoose;

export const VALID_CATEGORIES: readonly Category[] = [
  "black",
  "white",
  "politics",
  "gujarati",
] as const;

export const CATEGORY_PREFIX: Record<Category, string> = {
  black: "BLK",
  white: "WHT",
  politics: "POL",
  gujarati: "GUJ",
};

export interface ClientFrameDocument {
  _id: Types.ObjectId;
  globalId: string;
  separateId: string;
  category: Category;
  companyName: string;
  personName: string;
  whatsappNo: string;
  startDate: string;
  endDate: string;
  postFrameUrl: string;
  reelFrameUrl?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ClientFrameSchema = new Schema<ClientFrameDocument>(
  {
    globalId: { type: String, required: true, unique: true, trim: true },
    separateId: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: VALID_CATEGORIES,
      required: true,
      index: true,
    },
    companyName: { type: String, required: true, trim: true },
    personName: { type: String, required: true, trim: true },
    whatsappNo: { type: String, required: true, trim: true },
    startDate: { type: String, required: true, trim: true },
    endDate: { type: String, required: true, trim: true },
    postFrameUrl: { type: String, required: true, trim: true },
    reelFrameUrl: { type: String, required: false, trim: true },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

ClientFrameSchema.index({ category: 1, separateId: 1 });

export const ClientFrameModel: Model<ClientFrameDocument> =
  (mongoose.models.ClientFrame as Model<ClientFrameDocument> | undefined) ||
  mongoose.model<ClientFrameDocument>("ClientFrame", ClientFrameSchema);

export function isValidCategory(value: string): value is Category {
  return VALID_CATEGORIES.includes(value as Category);
}

export function formatGlobalId(seq: number): string {
  return `FF-${String(seq).padStart(3, "0")}`;
}

export function formatSeparateId(category: Category, seq: number): string {
  return `${CATEGORY_PREFIX[category]}-${String(seq).padStart(2, "0")}`;
}

export function serializeClientFrame(
  doc: ClientFrameDocument | (Omit<ClientFrameDocument, "createdAt" | "updatedAt"> & { createdAt?: Date | string }),
  assetCount?: number
): ClientFrame {
  const createdAtValue =
    doc.createdAt instanceof Date
      ? doc.createdAt.toISOString()
      : typeof doc.createdAt === "string"
        ? doc.createdAt
        : new Date().toISOString();

  return {
    id: String(doc._id),
    globalId: doc.globalId,
    separateId: doc.separateId,
    category: doc.category,
    companyName: doc.companyName,
    personName: doc.personName,
    whatsappNo: doc.whatsappNo,
    startDate: doc.startDate,
    endDate: doc.endDate,
    postFrameUrl: doc.postFrameUrl,
    ...(doc.reelFrameUrl ? { reelFrameUrl: doc.reelFrameUrl } : {}),
    ...(typeof assetCount === "number" ? { assetCount } : {}),
    createdAt: createdAtValue,
  };
}
