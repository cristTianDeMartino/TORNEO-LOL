import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { getCurrentAdminSession } from "@/lib/auth";
import {
  getPublicTournaments,
  serializeTournament,
  slugifyTournamentName,
} from "@/lib/tournamentData";
import type {
  ApiErrorResponse,
  CreateTournamentRequest,
  CreateTournamentResponse,
  TournamentListResponse,
} from "@/types/tournament";

const MIN_ROUNDS = 1;
const MAX_ROUNDS = 15;
const DEFAULT_ROUNDS = 5;

async function generateUniqueSlug(baseSlug: string): Promise<string> {
  const existing = await prisma.tournament.findMany({
    where: {
      OR: [{ slug: baseSlug }, { slug: { startsWith: `${baseSlug}-` } }],
    },
    select: { slug: true },
  });

  const existingSet = new Set(existing.map((item) => item.slug));
  if (!existingSet.has(baseSlug)) {
    return baseSlug;
  }

  for (let suffix = 2; suffix < 1000; suffix++) {
    const candidate = `${baseSlug}-${suffix}`;
    if (!existingSet.has(candidate)) {
      return candidate;
    }
  }

  return `${baseSlug}-${Date.now().toString(36)}`;
}

export async function GET() {
  try {
    const tournaments = await getPublicTournaments();
    return NextResponse.json<TournamentListResponse>(
      { tournaments },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error en GET /api/tournaments:", error);
    return NextResponse.json<ApiErrorResponse>(
      { error: "Error interno al obtener los torneos" },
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

    let body: Partial<CreateTournamentRequest>;
    try {
      body = (await request.json()) as Partial<CreateTournamentRequest>;
    } catch {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Cuerpo de solicitud JSON inválido" },
        { status: 400 }
      );
    }

    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 2 || name.length > 120) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "El nombre del torneo debe tener entre 2 y 120 caracteres" },
        { status: 400 }
      );
    }

    let totalRounds = DEFAULT_ROUNDS;
    if (body.totalRounds !== undefined && body.totalRounds !== null) {
      if (
        typeof body.totalRounds !== "number" ||
        !Number.isInteger(body.totalRounds) ||
        body.totalRounds < MIN_ROUNDS ||
        body.totalRounds > MAX_ROUNDS
      ) {
        return NextResponse.json<ApiErrorResponse>(
          {
            error: `El número de rondas debe ser un entero entre ${MIN_ROUNDS} y ${MAX_ROUNDS}`,
          },
          { status: 400 }
        );
      }
      totalRounds = body.totalRounds;
    }

    const rawSlug =
      typeof body.slug === "string" && body.slug.trim().length > 0
        ? body.slug.trim()
        : name;
    const baseSlug = slugifyTournamentName(rawSlug);
    const slug = await generateUniqueSlug(baseSlug);

    const created = await prisma.tournament.create({
      data: {
        name,
        slug,
        totalRounds,
        currentRound: 0,
        status: "DRAFT",
      },
      include: {
        _count: {
          select: {
            teams: true,
            matches: true,
          },
        },
      },
    });

    return NextResponse.json<CreateTournamentResponse>(
      { tournament: serializeTournament(created) },
      { status: 201 }
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Ya existe un torneo con ese slug. Intenta nuevamente." },
        { status: 409 }
      );
    }

    console.error("Error en POST /api/tournaments:", error);
    return NextResponse.json<ApiErrorResponse>(
      { error: "Error interno al crear el torneo" },
      { status: 500 }
    );
  }
}
