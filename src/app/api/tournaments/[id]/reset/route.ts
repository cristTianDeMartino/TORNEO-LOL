import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAdminSession } from "@/lib/auth";
import { serializeTournament } from "@/lib/tournamentData";
import type { ApiErrorResponse, TournamentDTO } from "@/types/tournament";

interface RouteContext {
  params: Promise<{ id: string }>;
}

/**
 * Reinicia todas las rondas y partidas de un torneo (borra todos los matches,
 * limpia `hadBye` en los equipos y vuelve el torneo a estado DRAFT conservando los equipos).
 */
export async function POST(_request: Request, context: RouteContext) {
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
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Torneo no encontrado" },
        { status: 404 }
      );
    }

    const updatedTournament = await prisma.$transaction(async (tx) => {
      await tx.match.deleteMany({
        where: { tournamentId: id },
      });

      await tx.team.updateMany({
        where: { tournamentId: id },
        data: { hadBye: false },
      });

      return tx.tournament.update({
        where: { id },
        data: {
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
    });

    return NextResponse.json<{ tournament: TournamentDTO; message: string }>(
      {
        tournament: serializeTournament(updatedTournament),
        message:
          "Partidas borradas y torneo reiniciado a Borrador (equipos conservados).",
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error en POST /api/tournaments/[id]/reset:", error);
    return NextResponse.json<ApiErrorResponse>(
      { error: "Error interno al reiniciar las rondas del torneo" },
      { status: 500 }
    );
  }
}
