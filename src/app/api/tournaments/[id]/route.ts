import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAdminSession } from "@/lib/auth";
import { serializeTournament } from "@/lib/tournamentData";
import type { ApiErrorResponse, TournamentDTO } from "@/types/tournament";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const tournament = await prisma.tournament.findFirst({
      where: {
        OR: [{ id }, { slug: id }],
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

    if (!tournament) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Torneo no encontrado" },
        { status: 404 }
      );
    }

    return NextResponse.json<{ tournament: TournamentDTO }>(
      { tournament: serializeTournament(tournament) },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error en GET /api/tournaments/[id]:", error);
    return NextResponse.json<ApiErrorResponse>(
      { error: "Error interno al consultar el torneo" },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const session = await getCurrentAdminSession();
    if (!session) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "No autorizado" },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const existing = await prisma.tournament.findUnique({
      where: { id },
      select: { id: true, name: true },
    });

    if (!existing) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Torneo no encontrado" },
        { status: 404 }
      );
    }

    await prisma.tournament.delete({
      where: { id },
    });

    return NextResponse.json(
      { deletedId: existing.id, name: existing.name },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error en DELETE /api/tournaments/[id]:", error);
    return NextResponse.json<ApiErrorResponse>(
      { error: "Error interno al eliminar el torneo" },
      { status: 500 }
    );
  }
}
