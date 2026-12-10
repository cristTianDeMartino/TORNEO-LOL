import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAdminSession } from "@/lib/auth";
import { calculateStandings } from "@/lib/standings";
import {
  generateAllSwissRoundsRandomly,
  generateSwissRound,
} from "@/lib/swissEngine";
import {
  generatePlayoffsBracket,
  getPlayoffAdvancementTarget,
} from "@/lib/playoffsEngine";
import {
  assignDefaultTimesToPairings,
  getDefaultPlayoffTime,
} from "@/lib/schedule";
import {
  serializeTournament,
  toMatchStage,
  toMatchStatus,
} from "@/lib/tournamentData";
import type {
  ApiErrorResponse,
  EngineMatchInput,
  EngineTeamInput,
  PlayoffStage,
  TournamentDTO,
} from "@/types/tournament";

interface RouteContext {
  params: Promise<{ id: string }>;
}

type SimulateAction = "AUTO" | "DEMO_TEAMS" | "SWISS_ALL" | "PLAYOFFS";

const DEMO_TEAMS_POOL: ReadonlyArray<{ name: string; tag: string }> = [
  { name: "T1 Academy", tag: "T1A" },
  { name: "G2 Esports", tag: "G2" },
  { name: "Fnatic", tag: "FNC" },
  { name: "Gen.G", tag: "GEN" },
  { name: "Cloud9", tag: "C9" },
  { name: "FlyQuest", tag: "FLY" },
  { name: "Karmine Corp", tag: "KC" },
  { name: "Movistar KOI", tag: "MKOI" },
  { name: "Isurus Gaming", tag: "ISG" },
  { name: "Estral Esports", tag: "EST" },
];

function randomLolDuration(min = 22, max = 44.5): number {
  return Math.round((min + Math.random() * (max - min)) * 10) / 10;
}

function randomBo3Result(teamAId: string, teamBId: string) {
  const aWins = Math.random() < 0.5;
  const loserScore = Math.random() < 0.55 ? 1 : 0;
  return {
    winnerId: aWins ? teamAId : teamBId,
    scoreA: aWins ? 2 : loserScore,
    scoreB: aWins ? loserScore : 2,
    durationMinutes: randomLolDuration(24, 42),
  };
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

    let action: SimulateAction = "AUTO";
    try {
      const rawText = await request.text();
      if (rawText.trim().length > 0) {
        const body = JSON.parse(rawText) as { action?: SimulateAction };
        if (
          body.action === "AUTO" ||
          body.action === "DEMO_TEAMS" ||
          body.action === "SWISS_ALL" ||
          body.action === "PLAYOFFS"
        ) {
          action = body.action;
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

    // --- 1. CARGAR EQUIPOS DEMO (solo en DRAFT) ---
    if (action === "DEMO_TEAMS") {
      if (tournament.status !== "DRAFT") {
        return NextResponse.json<ApiErrorResponse>(
          { error: "Solo se pueden cargar equipos demo en estado DRAFT." },
          { status: 400 }
        );
      }

      const existingLower = new Set(
        tournament.teams.map((t) => t.name.trim().toLowerCase())
      );
      const needed = Math.max(0, 10 - tournament.teams.length);
      const toCreate = DEMO_TEAMS_POOL.filter(
        (d) => !existingLower.has(d.name.toLowerCase())
      ).slice(0, needed);

      if (toCreate.length === 0) {
        return NextResponse.json<{ tournament: TournamentDTO; message: string }>(
          {
            tournament: serializeTournament(tournament),
            message: "Ya tienes suficientes equipos registrados para simular.",
          },
          { status: 200 }
        );
      }

      const updated = await prisma.$transaction(async (tx) => {
        await tx.team.createMany({
          data: toCreate.map((d) => ({
            tournamentId: tournament.id,
            name: d.name,
            tag: d.tag,
          })),
        });

        return tx.tournament.findUniqueOrThrow({
          where: { id: tournament.id },
          include: {
            _count: { select: { teams: true, matches: true } },
          },
        });
      });

      return NextResponse.json<{ tournament: TournamentDTO; message: string }>(
        {
          tournament: serializeTournament(updated),
          message: `Se agregaron ${toCreate.length} equipos demo (total: ${updated._count.teams}).`,
        },
        { status: 200 }
      );
    }

    // Resolver acción AUTO según el estado actual
    let resolvedAction: Exclude<SimulateAction, "AUTO" | "DEMO_TEAMS">;
    if (action === "AUTO") {
      const swissMatches = tournament.matches.filter((m) => m.stage === "SWISS");
      const hasPendingSwiss = swissMatches.some((m) => m.status !== "COMPLETED");

      if (
        tournament.status === "DRAFT" ||
        (tournament.status === "SWISS" &&
          (tournament.currentRound < tournament.totalRounds || hasPendingSwiss))
      ) {
        resolvedAction = "SWISS_ALL";
      } else {
        resolvedAction = "PLAYOFFS";
      }
    } else {
      resolvedAction = action;
    }

    // --- 2. SIMULAR FASE SUIZA COMPLETA ---
    if (resolvedAction === "SWISS_ALL") {
      if (tournament.status === "PLAYOFFS" || tournament.status === "FINISHED") {
        return NextResponse.json<ApiErrorResponse>(
          { error: "La Fase Suiza ya concluyó." },
          { status: 400 }
        );
      }

      if (tournament.teams.length < 2) {
        return NextResponse.json<ApiErrorResponse>(
          {
            error:
              "Agrega al menos 2 equipos (o usa 'Cargar equipos demo') antes de simular.",
          },
          { status: 400 }
        );
      }

      const engineTeams: EngineTeamInput[] = tournament.teams.map((t) => ({
        id: t.id,
        name: t.name,
        tag: t.tag,
        hadBye: t.hadBye,
      }));

      // Caso A: Desde DRAFT -> generar todas las rondas de golpe y simular todos los resultados
      if (
        tournament.status === "DRAFT" &&
        tournament.currentRound === 0 &&
        tournament.matches.filter((m) => m.stage === "SWISS").length === 0
      ) {
        let allPairings;
        try {
          allPairings = generateAllSwissRoundsRandomly(
            engineTeams,
            tournament.totalRounds
          );
        } catch (err) {
          return NextResponse.json<ApiErrorResponse>(
            {
              error:
                err instanceof Error
                  ? err.message
                  : "No se pudieron generar las rondas para la simulación.",
            },
            { status: 400 }
          );
        }

        const scheduledAllPairings = assignDefaultTimesToPairings(allPairings);

        const byeTeamIds = Array.from(
          new Set(
            scheduledAllPairings.filter((p) => p.isBye).map((p) => p.teamAId)
          )
        );

        const updatedTournament = await prisma.$transaction(async (tx) => {
          await tx.match.createMany({
            data: scheduledAllPairings.map((p) => {
              if (p.isBye || !p.teamBId) {
                return {
                  tournamentId: tournament.id,
                  stage: "SWISS",
                  roundNumber: p.roundNumber,
                  bracketPosition: null,
                  teamAId: p.teamAId,
                  teamBId: null,
                  isBye: true,
                  winnerId: p.teamAId,
                  scoreA: null,
                  scoreB: null,
                  durationMinutes: null,
                  scheduledTime: null,
                  status: "COMPLETED",
                };
              }
              const winnerId = Math.random() < 0.5 ? p.teamAId : p.teamBId;
              return {
                tournamentId: tournament.id,
                stage: "SWISS",
                roundNumber: p.roundNumber,
                bracketPosition: null,
                teamAId: p.teamAId,
                teamBId: p.teamBId,
                isBye: false,
                winnerId,
                scoreA: null,
                scoreB: null,
                durationMinutes: randomLolDuration(),
                scheduledTime: p.scheduledTime ?? null,
                status: "COMPLETED",
              };
            }),
          });

          if (byeTeamIds.length > 0) {
            await tx.team.updateMany({
              where: { id: { in: byeTeamIds } },
              data: { hadBye: true },
            });
          }

          return tx.tournament.update({
            where: { id: tournament.id },
            data: {
              currentRound: tournament.totalRounds,
              status: "SWISS",
            },
            include: {
              _count: { select: { teams: true, matches: true } },
            },
          });
        });

        return NextResponse.json<{ tournament: TournamentDTO; message: string }>(
          {
            tournament: serializeTournament(updatedTournament),
            message: `Simulación completa: se generaron y simularon las ${tournament.totalRounds} rondas suizas (${allPairings.length} partidas).`,
          },
          { status: 200 }
        );
      }

      // Caso B: Ya hay rondas suizas creadas -> simular pendientes y generar+simular rondas faltantes
      const existingSwiss = tournament.matches.filter((m) => m.stage === "SWISS");
      const updatesToApply: Array<{
        id: string;
        winnerId: string;
        durationMinutes: number;
      }> = [];

      const simulatedHistory: EngineMatchInput[] = existingSwiss.map((m) => {
        if (!m.isBye && m.status !== "COMPLETED" && m.teamAId && m.teamBId) {
          const winnerId = Math.random() < 0.5 ? m.teamAId : m.teamBId;
          const durationMinutes = randomLolDuration();
          updatesToApply.push({ id: m.id, winnerId, durationMinutes });
          return {
            id: m.id,
            stage: "SWISS",
            roundNumber: m.roundNumber,
            bracketPosition: m.bracketPosition,
            teamAId: m.teamAId,
            teamBId: m.teamBId,
            isBye: false,
            winnerId,
            durationMinutes,
            status: "COMPLETED",
          };
        }
        return {
          id: m.id,
          stage: toMatchStage(m.stage),
          roundNumber: m.roundNumber,
          bracketPosition: m.bracketPosition,
          teamAId: m.teamAId,
          teamBId: m.teamBId,
          isBye: m.isBye,
          winnerId: m.winnerId,
          durationMinutes: m.durationMinutes,
          status: toMatchStatus(m.status),
        };
      });

      const mutableTeams: EngineTeamInput[] = engineTeams.map((t) => ({ ...t }));
      const newMatchesToCreate: Array<{
        tournamentId: string;
        stage: string;
        roundNumber: number;
        bracketPosition: null;
        teamAId: string;
        teamBId: string | null;
        isBye: boolean;
        winnerId: string;
        scoreA: null;
        scoreB: null;
        durationMinutes: number | null;
        scheduledTime: string | null;
        status: string;
      }> = [];
      const newByeTeamIds = new Set<string>();

      for (let r = tournament.currentRound + 1; r <= tournament.totalRounds; r++) {
        let roundPairings;
        try {
          roundPairings = generateSwissRound(mutableTeams, simulatedHistory, r);
        } catch (err) {
          return NextResponse.json<ApiErrorResponse>(
            {
              error:
                err instanceof Error
                  ? err.message
                  : `No se pudo simular la Ronda ${r}.`,
            },
            { status: 400 }
          );
        }

        const scheduledRoundPairings =
          assignDefaultTimesToPairings(roundPairings);

        for (const p of scheduledRoundPairings) {
          if (p.isBye || !p.teamBId) {
            newByeTeamIds.add(p.teamAId);
            const teamRef = mutableTeams.find((t) => t.id === p.teamAId);
            if (teamRef) teamRef.hadBye = true;
            newMatchesToCreate.push({
              tournamentId: tournament.id,
              stage: "SWISS",
              roundNumber: r,
              bracketPosition: null,
              teamAId: p.teamAId,
              teamBId: null,
              isBye: true,
              winnerId: p.teamAId,
              scoreA: null,
              scoreB: null,
              durationMinutes: null,
              scheduledTime: null,
              status: "COMPLETED",
            });
            simulatedHistory.push({
              stage: "SWISS",
              roundNumber: r,
              teamAId: p.teamAId,
              teamBId: null,
              isBye: true,
              winnerId: p.teamAId,
              durationMinutes: null,
              status: "COMPLETED",
            });
          } else {
            const winnerId = Math.random() < 0.5 ? p.teamAId : p.teamBId;
            const durationMinutes = randomLolDuration();
            newMatchesToCreate.push({
              tournamentId: tournament.id,
              stage: "SWISS",
              roundNumber: r,
              bracketPosition: null,
              teamAId: p.teamAId,
              teamBId: p.teamBId,
              isBye: false,
              winnerId,
              scoreA: null,
              scoreB: null,
              durationMinutes,
              scheduledTime: p.scheduledTime ?? null,
              status: "COMPLETED",
            });
            simulatedHistory.push({
              stage: "SWISS",
              roundNumber: r,
              teamAId: p.teamAId,
              teamBId: p.teamBId,
              isBye: false,
              winnerId,
              durationMinutes,
              status: "COMPLETED",
            });
          }
        }
      }

      const updatedTournament = await prisma.$transaction(async (tx) => {
        for (const upd of updatesToApply) {
          await tx.match.update({
            where: { id: upd.id },
            data: {
              winnerId: upd.winnerId,
              durationMinutes: upd.durationMinutes,
              status: "COMPLETED",
            },
          });
        }

        if (newMatchesToCreate.length > 0) {
          await tx.match.createMany({ data: newMatchesToCreate });
        }

        if (newByeTeamIds.size > 0) {
          await tx.team.updateMany({
            where: { id: { in: Array.from(newByeTeamIds) } },
            data: { hadBye: true },
          });
        }

        return tx.tournament.update({
          where: { id: tournament.id },
          data: {
            currentRound: tournament.totalRounds,
            status: "SWISS",
          },
          include: {
            _count: { select: { teams: true, matches: true } },
          },
        });
      });

      return NextResponse.json<{ tournament: TournamentDTO; message: string }>(
        {
          tournament: serializeTournament(updatedTournament),
          message: `Fase Suiza simulada: ${updatesToApply.length} partida(s) completada(s) y ${newMatchesToCreate.length} partida(s) nueva(s) generada(s).`,
        },
        { status: 200 }
      );
    }

    // --- 3. SIMULAR PLAYOFFS (genera Top 8 si aún está en SWISS completado y simula hasta campeón) ---
    if (tournament.status === "FINISHED") {
      return NextResponse.json<ApiErrorResponse>(
        { error: "El torneo ya finalizó. Usa 'Reiniciar Rondas' para volver a simular." },
        { status: 400 }
      );
    }

    if (tournament.teams.length < 8) {
      return NextResponse.json<ApiErrorResponse>(
        { error: `Se requieren al menos 8 equipos para simular Playoffs Top 8 (actuales: ${tournament.teams.length}).` },
        { status: 400 }
      );
    }

    const updatedTournament = await prisma.$transaction(async (tx) => {
      let playoffRecords = await tx.match.findMany({
        where: {
          tournamentId: tournament.id,
          stage: { in: ["QUARTERFINAL", "SEMIFINAL", "FINAL"] },
        },
        orderBy: [{ roundNumber: "asc" }, { bracketPosition: "asc" }],
      });

      if (playoffRecords.length === 0) {
        const swissMatches = tournament.matches.filter(
          (m) => m.stage === "SWISS"
        );
        const standings = calculateStandings(
          tournament.teams.map((t) => ({
            id: t.id,
            name: t.name,
            tag: t.tag,
            hadBye: t.hadBye,
          })),
          swissMatches.map((m) => ({
            id: m.id,
            stage: toMatchStage(m.stage),
            roundNumber: m.roundNumber,
            bracketPosition: m.bracketPosition,
            teamAId: m.teamAId,
            teamBId: m.teamBId,
            isBye: m.isBye,
            winnerId: m.winnerId,
            durationMinutes: m.durationMinutes,
            status: toMatchStatus(m.status),
          }))
        );

        const bracket = generatePlayoffsBracket(standings);
        await tx.match.createMany({
          data: bracket.map((m) => ({
            tournamentId: tournament.id,
            stage: m.stage,
            roundNumber: m.roundNumber,
            bracketPosition: m.bracketPosition,
            teamAId: m.teamAId,
            teamBId: m.teamBId,
            isBye: false,
            winnerId: null,
            scoreA: null,
            scoreB: null,
            durationMinutes: null,
            scheduledTime: getDefaultPlayoffTime(m.stage, m.bracketPosition),
            status: "PENDING",
          })),
        });

        playoffRecords = await tx.match.findMany({
          where: {
            tournamentId: tournament.id,
            stage: { in: ["QUARTERFINAL", "SEMIFINAL", "FINAL"] },
          },
          orderBy: [{ roundNumber: "asc" }, { bracketPosition: "asc" }],
        });
      }

      // Simular etapa por etapa: QUARTERFINAL -> SEMIFINAL -> FINAL
      const stagesOrder: PlayoffStage[] = ["QUARTERFINAL", "SEMIFINAL", "FINAL"];
      for (const stage of stagesOrder) {
        const stageMatches = await tx.match.findMany({
          where: { tournamentId: tournament.id, stage },
          orderBy: { bracketPosition: "asc" },
        });

        for (const m of stageMatches) {
          if (m.status === "COMPLETED" && m.winnerId) {
            // Asegurar propagación si ya estaba completada
            if (m.bracketPosition !== null) {
              const target = getPlayoffAdvancementTarget(stage, m.bracketPosition);
              if (target) {
                const dest = await tx.match.findFirst({
                  where: {
                    tournamentId: tournament.id,
                    stage: target.nextStage,
                    bracketPosition: target.nextBracketPosition,
                  },
                });
                if (dest) {
                  await tx.match.update({
                    where: { id: dest.id },
                    data:
                      target.slot === "teamAId"
                        ? { teamAId: m.winnerId }
                        : { teamBId: m.winnerId },
                  });
                }
              }
            }
            continue;
          }

          if (!m.teamAId || !m.teamBId || m.bracketPosition === null) {
            continue;
          }

          const sim = randomBo3Result(m.teamAId, m.teamBId);
          await tx.match.update({
            where: { id: m.id },
            data: {
              winnerId: sim.winnerId,
              scoreA: sim.scoreA,
              scoreB: sim.scoreB,
              durationMinutes: sim.durationMinutes,
              status: "COMPLETED",
            },
          });

          const target = getPlayoffAdvancementTarget(stage, m.bracketPosition);
          if (target) {
            const dest = await tx.match.findFirst({
              where: {
                tournamentId: tournament.id,
                stage: target.nextStage,
                bracketPosition: target.nextBracketPosition,
              },
            });
            if (dest) {
              await tx.match.update({
                where: { id: dest.id },
                data:
                  target.slot === "teamAId"
                    ? { teamAId: sim.winnerId }
                    : { teamBId: sim.winnerId },
              });
            }
          }
        }
      }

      return tx.tournament.update({
        where: { id: tournament.id },
        data: { status: "FINISHED" },
        include: {
          _count: { select: { teams: true, matches: true } },
        },
      });
    });

    return NextResponse.json<{ tournament: TournamentDTO; message: string }>(
      {
        tournament: serializeTournament(updatedTournament),
        message:
          "Playoffs simulados hasta la Gran Final. ¡Campeón del torneo coronado!",
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error en POST /api/tournaments/[id]/simulate:", error);
    return NextResponse.json<ApiErrorResponse>(
      { error: "Error interno al ejecutar la simulación" },
      { status: 500 }
    );
  }
}
