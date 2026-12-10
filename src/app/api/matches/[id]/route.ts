import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getCurrentAdminSession } from "@/lib/auth";
import { getPlayoffAdvancementTarget } from "@/lib/playoffsEngine";
import {
  formatMatchTime,
  isValidTimeSlot,
  MAX_MATCHES_PER_SLOT,
} from "@/lib/schedule";
import {
  serializeMatch,
  toMatchStage,
  toTournamentStatus,
} from "@/lib/tournamentData";
import type {
  ApiErrorResponse,
  PlayoffStage,
  TournamentStatus,
  UpdateMatchRequest,
  UpdateMatchResponse,
} from "@/types/tournament";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function validateOptionalScore(
  value: unknown,
  fieldLabel: string
): { valid: boolean; parsed?: number | null; error?: string } {
  if (value === undefined) {
    return { valid: true, parsed: undefined };
  }
  if (value === null) {
    return { valid: true, parsed: null };
  }
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 0 ||
    value > 99
  ) {
    return {
      valid: false,
      error: `${fieldLabel} debe ser un número entero mayor o igual a 0`,
    };
  }
  return { valid: true, parsed: value };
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

    let body: Partial<UpdateMatchRequest>;
    try {
      body = (await request.json()) as Partial<UpdateMatchRequest>;
    } catch {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Cuerpo de solicitud JSON inválido" },
        { status: 400 }
      );
    }

    const match = await prisma.match.findUnique({
      where: { id },
      include: {
        tournament: true,
      },
    });

    if (!match) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Partida no encontrada" },
        { status: 404 }
      );
    }

    if (match.isBye) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "No se puede modificar una partida BYE" },
        { status: 400 }
      );
    }

    // Validación de scheduledTime si viene en el body
    const hasScheduledTime = body.scheduledTime !== undefined;
    let parsedScheduledTime: string | null | undefined = undefined;

    if (hasScheduledTime) {
      if (
        body.scheduledTime === null ||
        (typeof body.scheduledTime === "string" &&
          body.scheduledTime.trim() === "")
      ) {
        parsedScheduledTime = null;
      } else if (typeof body.scheduledTime === "string") {
        const rawTime = body.scheduledTime.trim();
        if (!isValidTimeSlot(rawTime)) {
          return NextResponse.json<ApiErrorResponse>(
            {
              error:
                "Horario inválido. Los horarios permitidos son de 7:00 PM (19:00) a 11:00 PM (23:00).",
            },
            { status: 400 }
          );
        }
        parsedScheduledTime = rawTime;
      } else {
        return NextResponse.json<ApiErrorResponse>(
          {
            error:
              "Horario inválido. Los horarios permitidos son de 7:00 PM (19:00) a 11:00 PM (23:00).",
          },
          { status: 400 }
        );
      }

      if (parsedScheduledTime !== null) {
        const sameSlotCount = await prisma.match.count({
          where: {
            tournamentId: match.tournamentId,
            stage: match.stage,
            roundNumber: match.roundNumber,
            isBye: false,
            scheduledTime: parsedScheduledTime,
            id: { not: match.id },
          },
        });

        if (sameSlotCount >= MAX_MATCHES_PER_SLOT) {
          return NextResponse.json<ApiErrorResponse>(
            {
              error: `Máximo ${MAX_MATCHES_PER_SLOT} partidos pueden coincidir a las ${formatMatchTime(parsedScheduledTime)} en esta ronda.`,
            },
            { status: 400 }
          );
        }
      }
    }

    const hasWinnerId = body.winnerId !== undefined;
    const winnerId =
      typeof body.winnerId === "string" ? body.winnerId.trim() : "";

    // Actualización exclusiva de horario (sin requerir winnerId ni equipos definidos)
    if (hasScheduledTime && !hasWinnerId) {
      const updatedMatch = await prisma.match.update({
        where: { id: match.id },
        data: {
          scheduledTime: parsedScheduledTime,
        },
        include: {
          teamA: true,
          teamB: true,
          winner: true,
        },
      });

      return NextResponse.json<UpdateMatchResponse>(
        {
          match: serializeMatch(updatedMatch),
          advancedMatch: null,
          tournamentStatus: toTournamentStatus(match.tournament.status),
        },
        { status: 200 }
      );
    }

    if (!winnerId) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Debes seleccionar un ganador válido (winnerId)" },
        { status: 400 }
      );
    }

    const stage = toMatchStage(match.stage);

    // --- FASE SUIZA ---
    if (stage === "SWISS") {
      if (
        match.tournament.status === "PLAYOFFS" ||
        match.tournament.status === "FINISHED"
      ) {
        return NextResponse.json<ApiErrorResponse>(
          {
            error:
              "No se pueden editar partidas de Fase Suiza una vez generados los Playoffs",
          },
          { status: 400 }
        );
      }

      if (!match.teamAId || !match.teamBId) {
        return NextResponse.json<ApiErrorResponse>(
          { error: "La partida no tiene ambos equipos asignados" },
          { status: 400 }
        );
      }

      if (winnerId !== match.teamAId && winnerId !== match.teamBId) {
        return NextResponse.json<ApiErrorResponse>(
          { error: "El ganador seleccionado no participa en esta partida" },
          { status: 400 }
        );
      }

      if (
        typeof body.durationMinutes !== "number" ||
        !Number.isFinite(body.durationMinutes) ||
        body.durationMinutes <= 0
      ) {
        return NextResponse.json<ApiErrorResponse>(
          {
            error:
              "La duración en minutos (durationMinutes) es obligatoria y debe ser un número mayor a 0 en Fase Suiza",
          },
          { status: 400 }
        );
      }

      const updatedMatch = await prisma.match.update({
        where: { id: match.id },
        data: {
          winnerId,
          durationMinutes: body.durationMinutes,
          ...(hasScheduledTime ? { scheduledTime: parsedScheduledTime } : {}),
          status: "COMPLETED",
        },
        include: {
          teamA: true,
          teamB: true,
          winner: true,
        },
      });

      return NextResponse.json<UpdateMatchResponse>(
        {
          match: serializeMatch(updatedMatch),
          advancedMatch: null,
          tournamentStatus: toTournamentStatus(match.tournament.status),
        },
        { status: 200 }
      );
    }

    // --- FASE DE PLAYOFFS (QUARTERFINAL | SEMIFINAL | FINAL) ---
    if (!match.teamAId || !match.teamBId) {
      return NextResponse.json<ApiErrorResponse>(
        {
          error:
            "Ambos equipos deben estar definidos en la llave antes de registrar el resultado",
        },
        { status: 400 }
      );
    }

    if (winnerId !== match.teamAId && winnerId !== match.teamBId) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "El ganador seleccionado no participa en esta serie" },
        { status: 400 }
      );
    }

    if (match.bracketPosition === null) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "La partida de Playoffs no tiene posición de llave válida" },
        { status: 400 }
      );
    }

    const scoreACheck = validateOptionalScore(body.scoreA, "scoreA");
    if (!scoreACheck.valid) {
      return NextResponse.json<ApiErrorResponse>(
        { error: scoreACheck.error ?? "scoreA inválido" },
        { status: 400 }
      );
    }

    const scoreBCheck = validateOptionalScore(body.scoreB, "scoreB");
    if (!scoreBCheck.valid) {
      return NextResponse.json<ApiErrorResponse>(
        { error: scoreBCheck.error ?? "scoreB inválido" },
        { status: 400 }
      );
    }

    let parsedDuration: number | null | undefined = undefined;
    if (body.durationMinutes !== undefined) {
      if (body.durationMinutes === null) {
        parsedDuration = null;
      } else if (
        typeof body.durationMinutes !== "number" ||
        !Number.isFinite(body.durationMinutes) ||
        body.durationMinutes <= 0
      ) {
        return NextResponse.json<ApiErrorResponse>(
          {
            error:
              "Si se proporciona duración en Playoffs, debe ser un número mayor a 0",
          },
          { status: 400 }
        );
      } else {
        parsedDuration = body.durationMinutes;
      }
    }

    const playoffStage: PlayoffStage = stage;
    const bracketPosition = match.bracketPosition;
    const target = getPlayoffAdvancementTarget(playoffStage, bracketPosition);

    const txResult = await prisma.$transaction(async (tx) => {
      const updatedCurrent = await tx.match.update({
        where: { id: match.id },
        data: {
          winnerId,
          scoreA:
            scoreACheck.parsed !== undefined
              ? scoreACheck.parsed
              : match.scoreA,
          scoreB:
            scoreBCheck.parsed !== undefined
              ? scoreBCheck.parsed
              : match.scoreB,
          durationMinutes:
            parsedDuration !== undefined
              ? parsedDuration
              : match.durationMinutes,
          ...(hasScheduledTime ? { scheduledTime: parsedScheduledTime } : {}),
          status: "COMPLETED",
        },
        include: {
          teamA: true,
          teamB: true,
          winner: true,
        },
      });

      let tournamentStatus: TournamentStatus = toTournamentStatus(
        match.tournament.status
      );
      let advancedMatchRecord = null;

      if (!target) {
        // Gran Final completada -> Torneo finalizado
        await tx.tournament.update({
          where: { id: match.tournamentId },
          data: { status: "FINISHED" },
        });
        tournamentStatus = "FINISHED";
      } else {
        const destMatch = await tx.match.findFirst({
          where: {
            tournamentId: match.tournamentId,
            stage: target.nextStage,
            bracketPosition: target.nextBracketPosition,
          },
        });

        if (destMatch) {
          const previousSlotTeamId =
            target.slot === "teamAId" ? destMatch.teamAId : destMatch.teamBId;
          const slotChanged =
            previousSlotTeamId !== null && previousSlotTeamId !== winnerId;

          const destUpdateData: {
            teamAId?: string | null;
            teamBId?: string | null;
            winnerId?: string | null;
            scoreA?: number | null;
            scoreB?: number | null;
            durationMinutes?: number | null;
            status?: string;
          } =
            target.slot === "teamAId"
              ? { teamAId: winnerId }
              : { teamBId: winnerId };

          if (slotChanged) {
            destUpdateData.winnerId = null;
            destUpdateData.scoreA = null;
            destUpdateData.scoreB = null;
            destUpdateData.durationMinutes = null;
            destUpdateData.status = "PENDING";
          }

          advancedMatchRecord = await tx.match.update({
            where: { id: destMatch.id },
            data: destUpdateData,
            include: {
              teamA: true,
              teamB: true,
              winner: true,
            },
          });

          if (slotChanged && destMatch.stage === "SEMIFINAL" && destMatch.bracketPosition !== null) {
            // Si la Semifinal afectada ya había avanzado un equipo a la Final, limpiar también ese slot de la Final
            const finalTarget = getPlayoffAdvancementTarget(
              "SEMIFINAL",
              destMatch.bracketPosition
            );
            if (finalTarget) {
              const finalMatch = await tx.match.findFirst({
                where: {
                  tournamentId: match.tournamentId,
                  stage: "FINAL",
                  bracketPosition: finalTarget.nextBracketPosition,
                },
              });

              if (finalMatch) {
                const finalUpdateData: {
                  teamAId?: string | null;
                  teamBId?: string | null;
                  winnerId: null;
                  scoreA: null;
                  scoreB: null;
                  durationMinutes: null;
                  status: string;
                } = {
                  ...(finalTarget.slot === "teamAId"
                    ? { teamAId: null }
                    : { teamBId: null }),
                  winnerId: null,
                  scoreA: null,
                  scoreB: null,
                  durationMinutes: null,
                  status: "PENDING",
                };

                await tx.match.update({
                  where: { id: finalMatch.id },
                  data: finalUpdateData,
                });
              }
            }

            if (tournamentStatus === "FINISHED") {
              await tx.tournament.update({
                where: { id: match.tournamentId },
                data: { status: "PLAYOFFS" },
              });
              tournamentStatus = "PLAYOFFS";
            }
          } else if (slotChanged && destMatch.stage === "FINAL") {
            if (tournamentStatus === "FINISHED") {
              await tx.tournament.update({
                where: { id: match.tournamentId },
                data: { status: "PLAYOFFS" },
              });
              tournamentStatus = "PLAYOFFS";
            }
          }
        }
      }

      return {
        updatedCurrent,
        advancedMatchRecord,
        tournamentStatus,
      };
    });

    return NextResponse.json<UpdateMatchResponse>(
      {
        match: serializeMatch(txResult.updatedCurrent),
        advancedMatch: txResult.advancedMatchRecord
          ? serializeMatch(txResult.advancedMatchRecord)
          : null,
        tournamentStatus: txResult.tournamentStatus,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error en PATCH /api/matches/[id]:", error);
    return NextResponse.json<ApiErrorResponse>(
      { error: "Error interno al actualizar el resultado de la partida" },
      { status: 500 }
    );
  }
}
