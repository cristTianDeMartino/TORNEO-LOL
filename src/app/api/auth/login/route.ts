import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  AUTH_COOKIE_NAME,
  getSessionCookieOptions,
  signAdminToken,
  verifyPassword,
} from "@/lib/auth";
import type {
  AdminDTO,
  ApiErrorResponse,
  LoginRequest,
  LoginResponse,
} from "@/types/tournament";

export async function POST(request: Request) {
  try {
    let body: Partial<LoginRequest>;
    try {
      body = (await request.json()) as Partial<LoginRequest>;
    } catch {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Cuerpo de solicitud JSON inválido" },
        { status: 400 }
      );
    }

    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Correo electrónico y contraseña requeridos" },
        { status: 400 }
      );
    }

    const admin = await prisma.admin.findUnique({
      where: { email },
    });

    if (!admin) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Credenciales inválidas" },
        { status: 401 }
      );
    }

    const isPasswordValid = await verifyPassword(password, admin.passwordHash);
    if (!isPasswordValid) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Credenciales inválidas" },
        { status: 401 }
      );
    }

    const token = await signAdminToken({
      sub: admin.id,
      email: admin.email,
      name: admin.name,
      role: "ADMIN",
    });

    const adminDto: AdminDTO = {
      id: admin.id,
      name: admin.name,
      email: admin.email,
      createdAt: admin.createdAt.toISOString(),
    };

    const response = NextResponse.json<LoginResponse>(
      { admin: adminDto },
      { status: 200 }
    );

    response.cookies.set(AUTH_COOKIE_NAME, token, getSessionCookieOptions());

    return response;
  } catch (error) {
    console.error("Error en POST /api/auth/login:", error);
    return NextResponse.json<ApiErrorResponse>(
      { error: "Error interno al iniciar sesión" },
      { status: 500 }
    );
  }
}
