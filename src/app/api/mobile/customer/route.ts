import { type NextRequest, NextResponse } from "next/server";
import {
  buildMobileCustomerResponse,
  MOBILE_CORS_HEADERS,
  mobileOptionsResponse,
} from "@/lib/mobile-customer";

export function OPTIONS() {
  return mobileOptionsResponse();
}

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const identifier =
      sp.get("identifier") ||
      sp.get("whatsapp") ||
      sp.get("code") ||
      sp.get("id") ||
      "";

    if (!identifier.trim()) {
      return NextResponse.json(
        {
          error:
            "Missing identifier query param (?identifier=..., ?whatsapp=..., ?code=..., or ?id=...).",
        },
        { status: 400, headers: MOBILE_CORS_HEADERS }
      );
    }

    return await buildMobileCustomerResponse(
      identifier,
      request.nextUrl.origin
    );
  } catch (error) {
    console.error("GET /api/mobile/customer error:", error);
    return NextResponse.json(
      { error: "Failed to load mobile customer feed." },
      { status: 500, headers: MOBILE_CORS_HEADERS }
    );
  }
}
