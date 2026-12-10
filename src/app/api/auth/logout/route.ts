import { NextResponse } from "next/server";
import { AUTH_COOKIE_NAME, getClearSessionCookieOptions } from "@/lib/auth";

export async function POST() {
  const response = NextResponse.json({ ok: true }, { status: 200 });
  response.cookies.set(AUTH_COOKIE_NAME, "", getClearSessionCookieOptions());
  return response;
}
