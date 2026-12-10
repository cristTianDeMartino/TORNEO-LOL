import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAdminSession } from "@/lib/auth";
import { calculateStandings } from "@/lib/standings";
import { generatePlayoffsBracket } from "@/lib/playoffsEngine";
import { getDefaultPlayoffTime } from "@/lib/schedule";
import {
  serializeMatch,
  serializeTournament,
  toMatchStage,
  toMatchStatus,
} from "@/lib/tournamentData";
import type {
  ApiErrorResponse,
  EngineMatchInput,
  EngineTeamInput,
  GeneratePlayoffsResponse,
} from "@/types/tournament";

interface RouteContext {
  params: Promise<{ id: string }>;
}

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
    const tournament = await prisma.tournament.findUnique({
      where: { id },
      include: {
        teams: true,
        matches: true,
      },
    });

    if (!tournament) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Torneo no encontrado" },
        { status: 404 }
      );
    }

    const existingPlayoffs = tournament.matches.some(
      (match) => match.stage !== "SWISS"
    );
    if (existingPlayoffs) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Las llaves de Playoffs ya fueron generadas para este torneo" },
        { status: 409 }
      );
    }

    if (tournament.status !== "SWISS") {
      return NextResponse.json<ApiErrorResponse>(
        {
          error:
            "El torneo debe estar en Fase Suiza para poder generar los Playoffs",
        },
        { status: 400 }
      );
    }

    if (tournament.currentRound < tournament.totalRounds) {
      return NextResponse.json<ApiErrorResponse>(
        {
          error: `Debes completar las ${tournament.totalRounds} rondas de la Fase Suiza antes de generar Playoffs (actual: Ronda ${tournament.currentRound})`,
        },
        { status: 400 }
      );
    }

    const swissMatches = tournament.matches.filter(
      (match) => match.stage === "SWISS"
    );
    const pendingSwiss = swissMatches.filter(
      (match) => match.status !== "COMPLETED"
    ).length;

    if (pendingSwiss > 0) {
      return NextResponse.json<ApiErrorResponse>(
        {
          error: `Aún quedan ${pendingSwiss} partida(s) pendiente(s) en la Fase Suiza`,
        },
        { status: 400 }
      );
    }

    if (tournament.teams.length < 8) {
      return NextResponse.json<ApiErrorResponse>(
        {
          error: `Se requieren al menos 8 equipos para generar los Playoffs Top 8 (registrados: ${tournament.teams.length})`,
        },
        { status: 400 }
      );
    }

    const engineTeams: EngineTeamInput[] = tournament.teams.map((team) => ({
      id: team.id,
      name: team.name,
      tag: team.tag,
      hadBye: team.hadBye,
    }));

    const engineMatches: EngineMatchInput[] = swissMatches.map((match) => ({
      id: match.id,
      stage: toMatchStage(match.stage),
      roundNumber: match.roundNumber,
      bracketPosition: match.bracketPosition,
      teamAId: match.teamAId,
      teamBId: match.teamBId,
      isBye: match.isBye,
      winnerId: match.winnerId,
      scoreA: match.scoreA,
      scoreB: match.scoreB,
      durationMinutes: match.durationMinutes,
      status: toMatchStatus(match.status),
    }));

    const standings = calculateStandings(engineTeams, engineMatches);

    let bracket;
    try {
      bracket = generatePlayoffsBracket(standings);
    } catch (engineError) {
      const message =
        engineError instanceof Error
          ? engineError.message
          : "No fue posible generar el bracket de Playoffs";
      return NextResponse.json<ApiErrorResponse>(
        { error: message },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.match.createMany({
        data: bracket.map((match) => ({
          tournamentId: tournament.id,
          stage: match.stage,
          roundNumber: match.roundNumber,
          bracketPosition: match.bracketPosition,
          teamAId: match.teamAId,
          teamBId: match.teamBId,
          isBye: false,
          winnerId: null,
          scoreA: null,
          scoreB: null,
          durationMinutes: null,
          scheduledTime: getDefaultPlayoffTime(
            match.stage,
            match.bracketPosition
          ),
          status: "PENDING",
        })),
      });

      const updatedTournament = await tx.tournament.update({
        where: { id: tournament.id },
        data: { status: "PLAYOFFS" },
        include: {
          _count: {
            select: {
              teams: true,
              matches: true,
            },
          },
        },
      });

      const createdPlayoffMatches = await tx.match.findMany({
        where: {
          tournamentId: tournament.id,
          stage: { not: "SWISS" },
        },
        include: {
          teamA: true,
          teamB: true,
          winner: true,
        },
        orderBy: [{ roundNumber: "asc" }, { bracketPosition: "asc" }],
      });

      return { updatedTournament, createdPlayoffMatches };
    });

    return NextResponse.json<GeneratePlayoffsResponse>(
      {
        tournament: serializeTournament(result.updatedTournament),
        matches: result.createdPlayoffMatches.map(serializeMatch),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error(
      "Error en POST /api/tournaments/[id]/playoffs/generate:",
      error
    );
    return NextResponse.json<ApiErrorResponse>(
      { error: "Error interno al generar los Playoffs" },
      { status: 500 }
    );
  }
}
