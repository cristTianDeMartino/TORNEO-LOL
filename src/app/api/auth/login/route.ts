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

    const username =
      typeof body.username === "string" ? body.username.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!username || !password) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Nombre de usuario y contraseña requeridos" },
        { status: 400 }
      );
    }

    const admin = await prisma.admin.findFirst({
      where: {
        username: {
          equals: username,
          mode: "insensitive",
        },
      },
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
      username: admin.username,
      role: "ADMIN",
    });

    const adminDto: AdminDTO = {
      id: admin.id,
      username: admin.username,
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
