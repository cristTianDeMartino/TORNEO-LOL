import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAdminSession } from "@/lib/auth";
import {
  generateAllSwissRoundsRandomly,
  generateSwissRound,
} from "@/lib/swissEngine";
import { assignDefaultTimesToPairings } from "@/lib/schedule";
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
  GenerateRoundResponse,
} from "@/types/tournament";

interface RouteContext {
  params: Promise<{ id: string }>;
}

interface GenerateRoundsBody {
  mode?: "NEXT" | "ALL";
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

    let mode: "NEXT" | "ALL" = "NEXT";
    try {
      const rawText = await request.text();
      if (rawText.trim().length > 0) {
        const parsed = JSON.parse(rawText) as GenerateRoundsBody;
        if (parsed.mode === "ALL" || parsed.mode === "NEXT") {
          mode = parsed.mode;
        }
      }
    } catch {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Cuerpo de solicitud JSON inválido" },
        { status: 400 }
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

    if (tournament.status !== "DRAFT" && tournament.status !== "SWISS") {
      return NextResponse.json<ApiErrorResponse>(
        {
          error:
            "No se pueden generar rondas suizas cuando el torneo ya está en Playoffs o Finalizado",
        },
        { status: 400 }
      );
    }

    if (tournament.teams.length < 2) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Se requieren al menos 2 equipos para iniciar la Fase Suiza" },
        { status: 400 }
      );
    }

    const swissMatches = tournament.matches.filter(
      (match) => match.stage === "SWISS"
    );

    const engineTeams: EngineTeamInput[] = tournament.teams.map((team) => ({
      id: team.id,
      name: team.name,
      tag: team.tag,
      hadBye: team.hadBye,
    }));

    // --- MODO ALL: generar TODAS las rondas suizas (1..totalRounds) de golpe ---
    if (mode === "ALL") {
      if (tournament.currentRound > 0 || swissMatches.length > 0) {
        return NextResponse.json<ApiErrorResponse>(
          {
            error:
              "El torneo ya tiene rondas generadas. Usa 'Reiniciar Rondas' si deseas sortear todas las rondas de nuevo.",
          },
          { status: 409 }
        );
      }

      let allPairings;
      try {
        allPairings = generateAllSwissRoundsRandomly(
          engineTeams,
          tournament.totalRounds
        );
      } catch (engineError) {
        const message =
          engineError instanceof Error
            ? engineError.message
            : "No fue posible generar todas las rondas de golpe";
        return NextResponse.json<ApiErrorResponse>(
          { error: message },
          { status: 400 }
        );
      }

      const scheduledAllPairings = assignDefaultTimesToPairings(allPairings);

      const byeTeamIds = Array.from(
        new Set(
          scheduledAllPairings.filter((p) => p.isBye).map((p) => p.teamAId)
        )
      );

      const result = await prisma.$transaction(async (tx) => {
        await tx.match.createMany({
          data: scheduledAllPairings.map((pairing) => ({
            tournamentId: tournament.id,
            stage: "SWISS",
            roundNumber: pairing.roundNumber,
            bracketPosition: null,
            teamAId: pairing.teamAId,
            teamBId: pairing.teamBId,
            isBye: pairing.isBye,
            winnerId: pairing.winnerId,
            scoreA: null,
            scoreB: null,
            durationMinutes: null,
            scheduledTime: pairing.isBye ? null : (pairing.scheduledTime ?? null),
            status: pairing.status,
          })),
        });

        if (byeTeamIds.length > 0) {
          await tx.team.updateMany({
            where: { id: { in: byeTeamIds } },
            data: { hadBye: true },
          });
        }

        const updatedTournament = await tx.tournament.update({
          where: { id: tournament.id },
          data: {
            currentRound: tournament.totalRounds,
            status: "SWISS",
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

        const createdMatches = await tx.match.findMany({
          where: {
            tournamentId: tournament.id,
            stage: "SWISS",
          },
          include: {
            teamA: true,
            teamB: true,
            winner: true,
          },
          orderBy: [{ roundNumber: "asc" }, { isBye: "asc" }, { id: "asc" }],
        });

        return { updatedTournament, createdMatches };
      });

      return NextResponse.json<GenerateRoundResponse>(
        {
          tournament: serializeTournament(result.updatedTournament),
          roundNumber: tournament.totalRounds,
          matches: result.createdMatches.map(serializeMatch),
        },
        { status: 201 }
      );
    }

    // --- MODO NEXT: generar una ronda a la vez (Suizo clásico) ---
    if (tournament.currentRound >= tournament.totalRounds) {
      return NextResponse.json<ApiErrorResponse>(
        {
          error: `Ya se generaron todas las rondas suizas configuradas (${tournament.totalRounds})`,
        },
        { status: 400 }
      );
    }

    if (tournament.currentRound > 0) {
      const currentRoundMatches = swissMatches.filter(
        (match) => match.roundNumber === tournament.currentRound
      );
      const pendingCount = currentRoundMatches.filter(
        (match) => match.status !== "COMPLETED"
      ).length;

      if (pendingCount > 0) {
        return NextResponse.json<ApiErrorResponse>(
          {
            error: `Debes completar las ${pendingCount} partida(s) pendiente(s) de la Ronda ${tournament.currentRound} antes de generar la siguiente`,
          },
          { status: 400 }
        );
      }
    }

    const nextRound = tournament.currentRound + 1;

    const alreadyGenerated = swissMatches.some(
      (match) => match.roundNumber === nextRound
    );
    if (alreadyGenerated) {
      return NextResponse.json<ApiErrorResponse>(
        { error: `La Ronda ${nextRound} ya fue generada anteriormente` },
        { status: 409 }
      );
    }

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

    let pairings;
    try {
      pairings = generateSwissRound(engineTeams, engineMatches, nextRound);
    } catch (engineError) {
      const message =
        engineError instanceof Error
          ? engineError.message
          : "No fue posible generar los emparejamientos para la siguiente ronda";
      return NextResponse.json<ApiErrorResponse>(
        { error: message },
        { status: 400 }
      );
    }

    const scheduledPairings = assignDefaultTimesToPairings(pairings);
    const byePairing = scheduledPairings.find((pairing) => pairing.isBye);

    const result = await prisma.$transaction(async (tx) => {
      await tx.match.createMany({
        data: scheduledPairings.map((pairing) => ({
          tournamentId: tournament.id,
          stage: "SWISS",
          roundNumber: pairing.roundNumber,
          bracketPosition: null,
          teamAId: pairing.teamAId,
          teamBId: pairing.teamBId,
          isBye: pairing.isBye,
          winnerId: pairing.winnerId,
          scoreA: null,
          scoreB: null,
          durationMinutes: null,
          scheduledTime: pairing.isBye ? null : (pairing.scheduledTime ?? null),
          status: pairing.status,
        })),
      });

      if (byePairing) {
        await tx.team.update({
          where: { id: byePairing.teamAId },
          data: { hadBye: true },
        });
      }

      const updatedTournament = await tx.tournament.update({
        where: { id: tournament.id },
        data: {
          currentRound: nextRound,
          status: "SWISS",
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

      const createdMatches = await tx.match.findMany({
        where: {
          tournamentId: tournament.id,
          stage: "SWISS",
          roundNumber: nextRound,
        },
        include: {
          teamA: true,
          teamB: true,
          winner: true,
        },
        orderBy: [{ isBye: "asc" }, { id: "asc" }],
      });

      return { updatedTournament, createdMatches };
    });

    return NextResponse.json<GenerateRoundResponse>(
      {
        tournament: serializeTournament(result.updatedTournament),
        roundNumber: nextRound,
        matches: result.createdMatches.map(serializeMatch),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error en POST /api/tournaments/[id]/rounds/generate:", error);
    return NextResponse.json<ApiErrorResponse>(
      { error: "Error interno al generar las rondas suizas" },
      { status: 500 }
    );
  }
}
