import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAdminSession } from "@/lib/auth";
import { verifyOpggProfile } from "@/lib/opgg";
import { serializePlayer } from "@/lib/tournamentData";
import type {
  ApiErrorResponse,
  PlayerInput,
  TeamPlayersResponse,
  UpdateTeamPlayersRequest,
} from "@/types/tournament";

const MAX_NICKNAME_LENGTH = 60;
const MAX_RIOT_TAG_LENGTH = 16;
const MAX_ROLE_LENGTH = 20;
const MAX_PLAYERS_PER_TEAM = 15;

interface RouteContext {
  params: Promise<{ id: string }>;
}

function normalizePlayerEntry(raw: unknown): {
  valid: boolean;
  value?: { nickname: string; riotTag: string; role: string | null };
  error?: string;
} {
  if (!raw || typeof raw !== "object") {
    return { valid: false, error: "Formato de jugador inválido" };
  }

  const entry = raw as Partial<PlayerInput> & { riotId?: string };

  let nickname = typeof entry.nickname === "string" ? entry.nickname.trim() : "";
  let riotTag = typeof entry.riotTag === "string" ? entry.riotTag.trim() : "";

  // Soporta también entradas combinadas tipo "Faker#KR1" en nickname o riotId
  if (!riotTag && nickname.includes("#")) {
    const hashIdx = nickname.lastIndexOf("#");
    riotTag = nickname.slice(hashIdx + 1).trim();
    nickname = nickname.slice(0, hashIdx).trim();
  } else if (!nickname && typeof entry.riotId === "string" && entry.riotId.trim()) {
    const combined = entry.riotId.trim();
    const hashIdx = combined.lastIndexOf("#");
    if (hashIdx > 0) {
      nickname = combined.slice(0, hashIdx).trim();
      riotTag = combined.slice(hashIdx + 1).trim();
    } else {
      nickname = combined;
    }
  }

  riotTag = riotTag.replace(/^#+/, "").trim();

  if (nickname.length < 1 || nickname.length > MAX_NICKNAME_LENGTH) {
    return {
      valid: false,
      error: `El nickname debe tener entre 1 y ${MAX_NICKNAME_LENGTH} caracteres`,
    };
  }

  if (riotTag.length > MAX_RIOT_TAG_LENGTH) {
    return {
      valid: false,
      error: `El #tag no puede exceder ${MAX_RIOT_TAG_LENGTH} caracteres`,
    };
  }

  const rawRole = typeof entry.role === "string" ? entry.role.trim() : "";
  if (rawRole.length > MAX_ROLE_LENGTH) {
    return {
      valid: false,
      error: `El rol no puede exceder ${MAX_ROLE_LENGTH} caracteres`,
    };
  }

  return {
    valid: true,
    value: {
      nickname,
      riotTag,
      role: rawRole ? rawRole.toUpperCase() : null,
    },
  };
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id: teamId } = await context.params;
    const team = await prisma.team.findUnique({
      where: { id: teamId },
      include: {
        players: {
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        },
      },
    });

    if (!team) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Equipo no encontrado" },
        { status: 404 }
      );
    }

    return NextResponse.json<TeamPlayersResponse>(
      {
        teamId: team.id,
        players: team.players.map(serializePlayer),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error en GET /api/teams/[id]/players:", error);
    return NextResponse.json<ApiErrorResponse>(
      { error: "Error interno al obtener los jugadores del equipo" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const session = await getCurrentAdminSession();
    if (!session) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "No autorizado" },
        { status: 401 }
      );
    }

    const { id: teamId } = await context.params;
    const team = await prisma.team.findUnique({
      where: { id: teamId },
      select: { id: true },
    });

    if (!team) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Equipo no encontrado" },
        { status: 404 }
      );
    }

    let body: Partial<UpdateTeamPlayersRequest>;
    try {
      body = (await request.json()) as Partial<UpdateTeamPlayersRequest>;
    } catch {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Cuerpo JSON inválido" },
        { status: 400 }
      );
    }

    if (!Array.isArray(body.players)) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Se requiere un arreglo 'players'" },
        { status: 400 }
      );
    }

    if (body.players.length > MAX_PLAYERS_PER_TEAM) {
      return NextResponse.json<ApiErrorResponse>(
        { error: `Máximo ${MAX_PLAYERS_PER_TEAM} jugadores por equipo` },
        { status: 400 }
      );
    }

    const normalized: Array<{
      nickname: string;
      riotTag: string;
      role: string | null;
      sortOrder: number;
    }> = [];

    for (let i = 0; i < body.players.length; i += 1) {
      const check = normalizePlayerEntry(body.players[i]);
      if (!check.valid || !check.value) {
        return NextResponse.json<ApiErrorResponse>(
          { error: `Jugador #${i + 1}: ${check.error ?? "Inválido"}` },
          { status: 400 }
        );
      }
      normalized.push({
        ...check.value,
        sortOrder: i,
      });
    }

    const enriched = await Promise.all(
      normalized.map(async (p) => ({
        ...p,
        opggUrl: await verifyOpggProfile(p.nickname, p.riotTag),
      }))
    );

    const saved = await prisma.$transaction(async (tx) => {
      await tx.player.deleteMany({ where: { teamId: team.id } });
      if (enriched.length > 0) {
        await tx.player.createMany({
          data: enriched.map((p) => ({
            teamId: team.id,
            nickname: p.nickname,
            riotTag: p.riotTag,
            role: p.role,
            opggUrl: p.opggUrl,
            sortOrder: p.sortOrder,
          })),
        });
      }
      return tx.player.findMany({
        where: { teamId: team.id },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      });
    });

    return NextResponse.json<TeamPlayersResponse>(
      {
        teamId: team.id,
        players: saved.map(serializePlayer),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error en PUT /api/teams/[id]/players:", error);
    return NextResponse.json<ApiErrorResponse>(
      { error: "Error interno al guardar el roster del equipo" },
      { status: 500 }
    );
  }
}
