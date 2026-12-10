import type { MatchStage, SwissPairing } from "@/types/tournament";

export const ALLOWED_TIME_SLOTS = [
  "19:00",
  "20:00",
  "21:00",
  "22:00",
  "23:00",
] as const;

export type MatchTimeSlot = (typeof ALLOWED_TIME_SLOTS)[number];

export const MAX_MATCHES_PER_SLOT = 2;

export const TIME_SLOT_LABELS: Readonly<Record<MatchTimeSlot, string>> = {
  "19:00": "7:00 PM",
  "20:00": "8:00 PM",
  "21:00": "9:00 PM",
  "22:00": "10:00 PM",
  "23:00": "11:00 PM",
};

/**
 * Secuencia por defecto de horarios para una ronda de Fase Suiza:
 *  - Partido 1      -> 19:00 (7:00 PM — solo 1 partido a las 7 PM)
 *  - Partidos 2 y 3 -> 20:00 (8:00 PM — 2 partidos)
 *  - Partidos 4 y 5 -> 21:00 (9:00 PM — últimos 2 partidos en jornada de 10 equipos)
 *  - Partidos 6 y 7 -> 22:00 (10:00 PM — jornadas con 12+ equipos)
 *  - Partidos 8 y 9 -> 23:00 (11:00 PM — jornadas con 16+ equipos)
 */
export const DEFAULT_SWISS_SLOT_SEQUENCE = [
  "19:00",
  "20:00",
  "20:00",
  "21:00",
  "21:00",
  "22:00",
  "22:00",
  "23:00",
  "23:00",
] as const;

export const DEFAULT_PLAYOFF_QUARTERFINAL_SLOTS = [
  "19:00",
  "20:00",
  "20:00",
  "21:00",
] as const;

export const DEFAULT_PLAYOFF_SEMIFINAL_SLOTS = [
  "20:00",
  "21:00",
] as const;

export const DEFAULT_PLAYOFF_FINAL_SLOT: MatchTimeSlot = "20:00";

export interface SchedulableMatchLike {
  id?: string;
  isBye?: boolean;
  scheduledTime: string | null | undefined;
}

/**
 * Valida que el valor sea un horario permitido ("19:00" .. "23:00").
 */
export function isValidTimeSlot(slot: unknown): slot is MatchTimeSlot {
  return (
    typeof slot === "string" &&
    (ALLOWED_TIME_SLOTS as readonly string[]).includes(slot)
  );
}

/**
 * Convierte un slot de 24h ("19:00" .. "23:00") a formato legible ("7:00 PM" .. "11:00 PM").
 */
export function formatMatchTime(slot: string | null | undefined): string {
  if (!slot) {
    return "Sin horario";
  }
  if (isValidTimeSlot(slot)) {
    return TIME_SLOT_LABELS[slot];
  }
  return slot;
}

/**
 * Asigna los horarios por defecto por ronda a una lista de emparejamientos Suizos.
 * Soporta tanto una sola ronda como múltiples rondas (modo "ALL").
 * Las rondas de BYE siempre reciben `scheduledTime: null`.
 */
export function assignDefaultTimesToPairings<
  T extends Pick<SwissPairing, "roundNumber" | "isBye">,
>(pairings: readonly T[]): Array<T & { scheduledTime: MatchTimeSlot | null }> {
  const realMatchCountByRound = new Map<number, number>();

  return pairings.map((pairing) => {
    if (pairing.isBye) {
      return {
        ...pairing,
        scheduledTime: null,
      };
    }

    const roundIndex = realMatchCountByRound.get(pairing.roundNumber) ?? 0;
    realMatchCountByRound.set(pairing.roundNumber, roundIndex + 1);

    const scheduledTime: MatchTimeSlot | null =
      DEFAULT_SWISS_SLOT_SEQUENCE[roundIndex] ?? null;

    return {
      ...pairing,
      scheduledTime,
    };
  });
}

/**
 * Devuelve el horario por defecto para una partida de Playoffs según etapa y posición.
 *  - Cuartos: Pos 1 -> 19:00, Pos 2 -> 20:00, Pos 3 -> 20:00, Pos 4 -> 21:00
 *  - Semifinales: Pos 1 -> 20:00, Pos 2 -> 21:00
 *  - Gran Final: 20:00
 */
export function getDefaultPlayoffTime(
  stage: MatchStage,
  bracketPosition: number | null | undefined
): MatchTimeSlot | null {
  if (stage === "QUARTERFINAL") {
    if (
      typeof bracketPosition !== "number" ||
      bracketPosition < 1 ||
      bracketPosition > DEFAULT_PLAYOFF_QUARTERFINAL_SLOTS.length
    ) {
      return null;
    }
    return DEFAULT_PLAYOFF_QUARTERFINAL_SLOTS[bracketPosition - 1];
  }

  if (stage === "SEMIFINAL") {
    if (
      typeof bracketPosition !== "number" ||
      bracketPosition < 1 ||
      bracketPosition > DEFAULT_PLAYOFF_SEMIFINAL_SLOTS.length
    ) {
      return null;
    }
    return DEFAULT_PLAYOFF_SEMIFINAL_SLOTS[bracketPosition - 1];
  }

  if (stage === "FINAL") {
    return DEFAULT_PLAYOFF_FINAL_SLOT;
  }

  return null;
}

/**
 * Cuenta cuántas partidas reales (no BYE) tienen asignado un horario específico,
 * excluyendo opcionalmente una partida (útil al re-editar el mismo partido).
 */
export function countMatchesInSlot(
  matches: readonly SchedulableMatchLike[],
  slot: string,
  excludeMatchId?: string
): number {
  let count = 0;
  for (const match of matches) {
    if (match.isBye) {
      continue;
    }
    if (excludeMatchId && match.id === excludeMatchId) {
      continue;
    }
    if (match.scheduledTime === slot) {
      count += 1;
    }
  }
  return count;
}

/**
 * Verifica si se puede asignar un horario sin exceder el límite de MAX_MATCHES_PER_SLOT (2)
 * en el conjunto de partidas de la misma ronda/etapa.
 */
export function canAssignSlot(
  matches: readonly SchedulableMatchLike[],
  slot: string | null,
  excludeMatchId?: string
): boolean {
  if (slot === null || slot === "") {
    return true;
  }
  if (!isValidTimeSlot(slot)) {
    return false;
  }
  return (
    countMatchesInSlot(matches, slot, excludeMatchId) < MAX_MATCHES_PER_SLOT
  );
}
