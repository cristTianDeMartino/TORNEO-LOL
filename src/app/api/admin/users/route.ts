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

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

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
        name: true,
        email: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const admins: AdminDTO[] = records.map((record) => ({
      id: record.id,
      name: record.name,
      email: record.email,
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

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (name.length < 2) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "El nombre debe tener al menos 2 caracteres" },
        { status: 400 }
      );
    }

    if (!EMAIL_REGEX.test(email)) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Ingresa un correo electrónico válido" },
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

    const existingAdmin = await prisma.admin.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingAdmin) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Ya existe un administrador registrado con ese correo" },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);

    const created = await prisma.admin.create({
      data: {
        name,
        email,
        passwordHash,
      },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
      },
    });

    const adminDto: AdminDTO = {
      id: created.id,
      name: created.name,
      email: created.email,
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
        { error: "Ya existe un administrador registrado con ese correo" },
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
