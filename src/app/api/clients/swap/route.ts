import { type NextRequest, NextResponse } from "next/server";
import { connectToDatabase, mongoose } from "@/lib/mongodb";
import { ClientFrameModel, serializeClientFrame } from "@/models/ClientFrame";

type SwapMode = "whatsapp" | "sequence";

interface SwapRequestBody {
  userAId?: string;
  userBId?: string;
  mode?: SwapMode;
}

function isTransactionUnsupportedError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const message = error.message.toLowerCase();
  return (
    message.includes("transaction numbers are only allowed on a replica set") ||
    message.includes("does not support transactions")
  );
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as SwapRequestBody;
    const { userAId, userBId, mode } = body;

    if (!userAId || !userBId) {
      return NextResponse.json(
        { error: "Both userAId and userBId are required." },
        { status: 400 }
      );
    }

    if (userAId === userBId) {
      return NextResponse.json(
        { error: "Cannot swap a client record with itself." },
        { status: 400 }
      );
    }

    if (
      !mongoose.Types.ObjectId.isValid(userAId) ||
      !mongoose.Types.ObjectId.isValid(userBId)
    ) {
      return NextResponse.json(
        { error: "Invalid userAId or userBId." },
        { status: 400 }
      );
    }

    if (mode !== "whatsapp" && mode !== "sequence") {
      return NextResponse.json(
        { error: 'mode must be "whatsapp" or "sequence".' },
        { status: 400 }
      );
    }

    await connectToDatabase();

    const [userA, userB] = await Promise.all([
      ClientFrameModel.findById(userAId).lean(),
      ClientFrameModel.findById(userBId).lean(),
    ]);

    if (!userA || !userB) {
      return NextResponse.json(
        { error: "One or both client records were not found." },
        { status: 404 }
      );
    }

    if (mode === "sequence" && userA.category !== userB.category) {
      return NextResponse.json(
        {
          error:
            "Clients must belong to the same category to swap sequence order.",
        },
        { status: 400 }
      );
    }

    const field: "whatsappNo" | "separateId" =
      mode === "whatsapp" ? "whatsappNo" : "separateId";
    const valueA = userA[field];
    const valueB = userB[field];

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await ClientFrameModel.updateOne(
          { _id: userA._id },
          { $set: { [field]: valueB } },
          { session, runValidators: true }
        );
        await ClientFrameModel.updateOne(
          { _id: userB._id },
          { $set: { [field]: valueA } },
          { session, runValidators: true }
        );
      });
    } catch (txError) {
      if (!isTransactionUnsupportedError(txError)) {
        throw txError;
      }

      // Fallback for standalone MongoDB instances without replica-set transactions
      await ClientFrameModel.updateOne(
        { _id: userA._id },
        { $set: { [field]: valueB } },
        { runValidators: true }
      );
      try {
        await ClientFrameModel.updateOne(
          { _id: userB._id },
          { $set: { [field]: valueA } },
          { runValidators: true }
        );
      } catch (secondError) {
        // Compensate first write if second update fails
        await ClientFrameModel.updateOne(
          { _id: userA._id },
          { $set: { [field]: valueA } }
        );
        throw secondError;
      }
    } finally {
      await session.endSession();
    }

    const [updatedA, updatedB] = await Promise.all([
      ClientFrameModel.findById(userA._id).lean(),
      ClientFrameModel.findById(userB._id).lean(),
    ]);

    return NextResponse.json({
      swapped: true,
      mode,
      clients: [
        updatedA ? serializeClientFrame(updatedA) : null,
        updatedB ? serializeClientFrame(updatedB) : null,
      ].filter(Boolean),
    });
  } catch (error) {
    console.error("POST /api/clients/swap error:", error);
    return NextResponse.json(
      { error: "Failed to swap client records." },
      { status: 500 }
    );
  }
}
