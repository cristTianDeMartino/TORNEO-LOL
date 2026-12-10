import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { getCurrentAdminSession, hashPassword } from "@/lib/auth";
import type {
  AdminDTO,
  AdminListResponse,
  ApiErrorResponse,
  CreateAdminRequest,
  CreateAdminResponse,
} from "@/types/tournament";

const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,40}$/;
const MIN_PASSWORD_LENGTH = 6;

export async function GET() {
  try {
    const session = await getCurrentAdminSession();
    if (!session) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "No autorizado" },
        { status: 401 }
      );
    }

    const records = await prisma.admin.findMany({
      select: {
        id: true,
        username: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const admins: AdminDTO[] = records.map((record) => ({
      id: record.id,
      username: record.username,
      createdAt: record.createdAt.toISOString(),
    }));

    return NextResponse.json<AdminListResponse>({ admins }, { status: 200 });
  } catch (error) {
    console.error("Error en GET /api/admin/users:", error);
    return NextResponse.json<ApiErrorResponse>(
      { error: "Error interno al obtener administradores" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await getCurrentAdminSession();
    if (!session) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "No autorizado" },
        { status: 401 }
      );
    }

    let body: Partial<CreateAdminRequest>;
    try {
      body = (await request.json()) as Partial<CreateAdminRequest>;
    } catch {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Cuerpo de solicitud JSON inválido" },
        { status: 400 }
      );
    }

    const username =
      typeof body.username === "string" ? body.username.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!USERNAME_REGEX.test(username)) {
      return NextResponse.json<ApiErrorResponse>(
        {
          error:
            "El nombre de usuario debe tener entre 3 y 40 caracteres (solo letras, números, puntos, guiones o guion bajo)",
        },
        { status: 400 }
      );
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      return NextResponse.json<ApiErrorResponse>(
        {
          error: `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres`,
        },
        { status: 400 }
      );
    }

    const existingAdmin = await prisma.admin.findFirst({
      where: {
        username: {
          equals: username,
          mode: "insensitive",
        },
      },
      select: { id: true },
    });

    if (existingAdmin) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Ya existe un administrador registrado con ese usuario" },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);

    const created = await prisma.admin.create({
      data: {
        username,
        passwordHash,
      },
      select: {
        id: true,
        username: true,
        createdAt: true,
      },
    });

    const adminDto: AdminDTO = {
      id: created.id,
      username: created.username,
      createdAt: created.createdAt.toISOString(),
    };

    return NextResponse.json<CreateAdminResponse>(
      { admin: adminDto },
      { status: 201 }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Ya existe un administrador registrado con ese usuario" },
        { status: 409 }
      );
    }

    console.error("Error en POST /api/admin/users:", error);
    return NextResponse.json<ApiErrorResponse>(
      { error: "Error interno al crear el administrador" },
      { status: 500 }
    );
  }
}
