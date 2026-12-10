import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAdminSession } from "@/lib/auth";
import { serializeTeam } from "@/lib/tournamentData";
import type {
  ApiErrorResponse,
  CreateTeamRequest,
  TeamDTO,
  TeamResponse,
  UpdateTeamRequest,
} from "@/types/tournament";

const MAX_TEAM_NAME_LENGTH = 80;
const MAX_TEAM_TAG_LENGTH = 6;

interface RouteContext {
  params: Promise<{ id: string }>;
}

function normalizeTag(rawTag: unknown): {
  valid: boolean;
  value: string | null;
  error?: string;
} {
  if (rawTag === undefined || rawTag === null) {
    return { valid: true, value: null };
  }
  if (typeof rawTag !== "string") {
    return {
      valid: false,
      value: null,
      error: "El tag del equipo debe ser una cadena de texto",
    };
  }
  const trimmed = rawTag.trim();
  if (trimmed.length === 0) {
    return { valid: true, value: null };
  }
  if (trimmed.length > MAX_TEAM_TAG_LENGTH) {
    return {
      valid: false,
      value: null,
      error: `El tag del equipo no puede exceder ${MAX_TEAM_TAG_LENGTH} caracteres`,
    };
  }
  return { valid: true, value: trimmed };
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const tournament = await prisma.tournament.findFirst({
      where: {
        OR: [{ id }, { slug: id }],
      },
      include: {
        teams: {
          orderBy: { name: "asc" },
          include: {
            players: {
              orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
            },
          },
        },
      },
    });

    if (!tournament) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Torneo no encontrado" },
        { status: 404 }
      );
    }

    const teams: TeamDTO[] = tournament.teams.map(serializeTeam);
    return NextResponse.json<{ teams: TeamDTO[] }>({ teams }, { status: 200 });
  } catch (error) {
    console.error("Error en GET /api/tournaments/[id]/teams:", error);
    return NextResponse.json<ApiErrorResponse>(
      { error: "Error interno al obtener los equipos" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const session = await getCurrentAdminSession();
    if (!session) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "No autorizado" },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const tournament = await prisma.tournament.findUnique({
      where: { id },
      include: { teams: { select: { id: true, name: true } } },
    });

    if (!tournament) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Torneo no encontrado" },
        { status: 404 }
      );
    }

    if (tournament.status !== "DRAFT") {
      return NextResponse.json<ApiErrorResponse>(
        {
          error:
            "Solo se pueden agregar equipos mientras el torneo está en estado DRAFT",
        },
        { status: 400 }
      );
    }

    let body: Partial<CreateTeamRequest>;
    try {
      body = (await request.json()) as Partial<CreateTeamRequest>;
    } catch {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Cuerpo de solicitud JSON inválido" },
        { status: 400 }
      );
    }

    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 1 || name.length > MAX_TEAM_NAME_LENGTH) {
      return NextResponse.json<ApiErrorResponse>(
        {
          error: `El nombre del equipo debe tener entre 1 y ${MAX_TEAM_NAME_LENGTH} caracteres`,
        },
        { status: 400 }
      );
    }

    const tagCheck = normalizeTag(body.tag);
    if (!tagCheck.valid) {
      return NextResponse.json<ApiErrorResponse>(
        { error: tagCheck.error ?? "Tag inválido" },
        { status: 400 }
      );
    }

    const duplicateName = tournament.teams.some(
      (existing) => existing.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicateName) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Ya existe un equipo con ese nombre en este torneo" },
        { status: 409 }
      );
    }

    const created = await prisma.team.create({
      data: {
        tournamentId: tournament.id,
        name,
        tag: tagCheck.value,
        hadBye: false,
      },
    });

    return NextResponse.json<TeamResponse>(
      { team: serializeTeam(created) },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error en POST /api/tournaments/[id]/teams:", error);
    return NextResponse.json<ApiErrorResponse>(
      { error: "Error interno al agregar el equipo" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const session = await getCurrentAdminSession();
    if (!session) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "No autorizado" },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const tournament = await prisma.tournament.findUnique({
      where: { id },
      include: { teams: { select: { id: true, name: true } } },
    });

    if (!tournament) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Torneo no encontrado" },
        { status: 404 }
      );
    }

    if (tournament.status !== "DRAFT") {
      return NextResponse.json<ApiErrorResponse>(
        {
          error:
            "Solo se pueden editar equipos mientras el torneo está en estado DRAFT",
        },
        { status: 400 }
      );
    }

    let body: Partial<UpdateTeamRequest>;
    try {
      body = (await request.json()) as Partial<UpdateTeamRequest>;
    } catch {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Cuerpo de solicitud JSON inválido" },
        { status: 400 }
      );
    }

    const teamId = typeof body.teamId === "string" ? body.teamId.trim() : "";
    if (!teamId) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "El campo teamId es obligatorio" },
        { status: 400 }
      );
    }

    const existingTeam = tournament.teams.find((t) => t.id === teamId);
    if (!existingTeam) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Equipo no encontrado en este torneo" },
        { status: 404 }
      );
    }

    const updateData: { name?: string; tag?: string | null } = {};

    if (body.name !== undefined) {
      if (typeof body.name !== "string") {
        return NextResponse.json<ApiErrorResponse>(
          { error: "El nombre del equipo debe ser una cadena de texto" },
          { status: 400 }
        );
      }
      const trimmedName = body.name.trim();
      if (
        trimmedName.length < 1 ||
        trimmedName.length > MAX_TEAM_NAME_LENGTH
      ) {
        return NextResponse.json<ApiErrorResponse>(
          {
            error: `El nombre del equipo debe tener entre 1 y ${MAX_TEAM_NAME_LENGTH} caracteres`,
          },
          { status: 400 }
        );
      }

      const duplicate = tournament.teams.some(
        (t) =>
          t.id !== teamId &&
          t.name.toLowerCase() === trimmedName.toLowerCase()
      );
      if (duplicate) {
        return NextResponse.json<ApiErrorResponse>(
          { error: "Ya existe otro equipo con ese nombre en este torneo" },
          { status: 409 }
        );
      }

      updateData.name = trimmedName;
    }

    if (body.tag !== undefined) {
      const tagCheck = normalizeTag(body.tag);
      if (!tagCheck.valid) {
        return NextResponse.json<ApiErrorResponse>(
          { error: tagCheck.error ?? "Tag inválido" },
          { status: 400 }
        );
      }
      updateData.tag = tagCheck.value;
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Debes proporcionar al menos name o tag para actualizar" },
        { status: 400 }
      );
    }

    const updated = await prisma.team.update({
      where: { id: teamId },
      data: updateData,
    });

    return NextResponse.json<TeamResponse>(
      { team: serializeTeam(updated) },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error en PATCH /api/tournaments/[id]/teams:", error);
    return NextResponse.json<ApiErrorResponse>(
      { error: "Error interno al actualizar el equipo" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    const session = await getCurrentAdminSession();
    if (!session) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "No autorizado" },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const tournament = await prisma.tournament.findUnique({
      where: { id },
      select: { id: true, status: true },
    });

    if (!tournament) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Torneo no encontrado" },
        { status: 404 }
      );
    }

    if (tournament.status !== "DRAFT") {
      return NextResponse.json<ApiErrorResponse>(
        {
          error:
            "Solo se pueden eliminar equipos mientras el torneo está en estado DRAFT",
        },
        { status: 400 }
      );
    }

    const url = new URL(request.url);
    let teamId = url.searchParams.get("teamId")?.trim() ?? "";

    if (!teamId) {
      try {
        const body = (await request.json()) as { teamId?: unknown };
        if (typeof body?.teamId === "string") {
          teamId = body.teamId.trim();
        }
      } catch {
        // Sin cuerpo JSON válido; se validará teamId abajo
      }
    }

    if (!teamId) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "El parámetro teamId es obligatorio" },
        { status: 400 }
      );
    }

    const existingTeam = await prisma.team.findFirst({
      where: {
        id: teamId,
        tournamentId: tournament.id,
      },
      select: { id: true },
    });

    if (!existingTeam) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Equipo no encontrado en este torneo" },
        { status: 404 }
      );
    }

    await prisma.team.delete({
      where: { id: existingTeam.id },
    });

    return NextResponse.json<{ deletedId: string }>(
      { deletedId: existingTeam.id },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error en DELETE /api/tournaments/[id]/teams:", error);
    return NextResponse.json<ApiErrorResponse>(
      { error: "Error interno al eliminar el equipo" },
      { status: 500 }
    );
  }
}
