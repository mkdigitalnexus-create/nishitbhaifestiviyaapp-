import type { Model } from "mongoose";
import { connectToDatabase, mongoose } from "@/lib/mongodb";

const { Schema } = mongoose;

export interface CounterDocument {
  _id: string;
  seq: number;
}

const CounterSchema = new Schema<CounterDocument>(
  {
    _id: { type: String, required: true },
    seq: { type: Number, required: true, default: 0 },
  },
  {
    versionKey: false,
  }
);

export const CounterModel: Model<CounterDocument> =
  (mongoose.models.Counter as Model<CounterDocument> | undefined) ||
  mongoose.model<CounterDocument>("Counter", CounterSchema);

/**
 * Atomically increments and returns the next numeric sequence for `name`.
 */
export async function getNextSequence(name: string): Promise<number> {
  await connectToDatabase();
  const updated = await CounterModel.findByIdAndUpdate(
    name,
    { $inc: { seq: 1 } },
    { returnDocument: "after", upsert: true }
  ).lean();

  if (!updated) {
    throw new Error(`Failed to increment counter "${name}"`);
  }

  return updated.seq;
}
