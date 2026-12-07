import { type NextRequest, NextResponse } from "next/server";
import {
  buildMobileCustomerResponse,
  MOBILE_CORS_HEADERS,
  mobileOptionsResponse,
} from "@/lib/mobile-customer";

export function OPTIONS() {
  return mobileOptionsResponse();
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ identifier: string }> }
) {
  try {
    const { identifier } = await params;
    return await buildMobileCustomerResponse(
      decodeURIComponent(identifier),
      request.nextUrl.origin
    );
  } catch (error) {
    console.error("GET /api/mobile/customer/[identifier] error:", error);
    return NextResponse.json(
      { error: "Failed to load mobile customer feed." },
      { status: 500, headers: MOBILE_CORS_HEADERS }
    );
  }
}
