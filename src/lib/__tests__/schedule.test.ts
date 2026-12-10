import { describe, expect, it } from "vitest";
import {
  ALLOWED_TIME_SLOTS,
  MAX_MATCHES_PER_SLOT,
  assignDefaultTimesToPairings,
  canAssignSlot,
  countMatchesInSlot,
  formatMatchSchedule,
  formatMatchTime,
  getDefaultPlayoffTime,
  getMatchDay,
  getPlayoffStageDay,
  getSwissRoundDay,
  isValidTimeSlot,
} from "@/lib/schedule";
import type { SwissPairing } from "@/types/tournament";

function makeRealPairing(
  roundNumber: number,
  index: number
): SwissPairing {
  return {
    roundNumber,
    teamAId: `team-${roundNumber}-${index}-a`,
    teamBId: `team-${roundNumber}-${index}-b`,
    isBye: false,
    winnerId: null,
    status: "PENDING",
  };
}

function makeByePairing(roundNumber: number): SwissPairing {
  return {
    roundNumber,
    teamAId: `team-${roundNumber}-bye`,
    teamBId: null,
    isBye: true,
    winnerId: `team-${roundNumber}-bye`,
    status: "COMPLETED",
  };
}

describe("schedule helpers", () => {
  describe("isValidTimeSlot & formatMatchTime", () => {
    it("acepta únicamente los horarios permitidos de 19:00 a 23:00", () => {
      for (const slot of ALLOWED_TIME_SLOTS) {
        expect(isValidTimeSlot(slot)).toBe(true);
      }

      expect(formatMatchTime("19:00")).toBe("7:00 PM");
      expect(formatMatchTime("20:00")).toBe("8:00 PM");
      expect(formatMatchTime("21:00")).toBe("9:00 PM");
      expect(formatMatchTime("22:00")).toBe("10:00 PM");
      expect(formatMatchTime("23:00")).toBe("11:00 PM");
    });

    it("rechaza horarios fuera de rango o con formato inválido", () => {
      expect(isValidTimeSlot("18:00")).toBe(false);
      expect(isValidTimeSlot("00:00")).toBe(false);
      expect(isValidTimeSlot("24:00")).toBe(false);
      expect(isValidTimeSlot("7:00 PM")).toBe(false);
      expect(isValidTimeSlot("19:30")).toBe(false);
      expect(isValidTimeSlot("")).toBe(false);
      expect(isValidTimeSlot("invalid")).toBe(false);
      expect(isValidTimeSlot(null)).toBe(false);
      expect(isValidTimeSlot(undefined)).toBe(false);
      expect(isValidTimeSlot(1900)).toBe(false);
    });
  });

  describe("assignDefaultTimesToPairings", () => {
    it("asigna 1@7PM, 2@8PM y 2@9PM para una jornada de 10 equipos (5 partidas)", () => {
      const pairings: SwissPairing[] = [
        makeRealPairing(1, 1),
        makeRealPairing(1, 2),
        makeRealPairing(1, 3),
        makeRealPairing(1, 4),
        makeRealPairing(1, 5),
      ];

      const scheduled = assignDefaultTimesToPairings(pairings);
      const times = scheduled.map((p) => p.scheduledTime);

      expect(times).toEqual(["19:00", "20:00", "20:00", "21:00", "21:00"]);
      expect(times.filter((t) => t === "19:00")).toHaveLength(1);
      expect(times.filter((t) => t === "20:00")).toHaveLength(2);
      expect(times.filter((t) => t === "21:00")).toHaveLength(2);
    });

    it("asigna el mismo patrón a 5 partidas reales y null al BYE para 11 equipos", () => {
      const pairings: SwissPairing[] = [
        makeRealPairing(2, 1),
        makeRealPairing(2, 2),
        makeByePairing(2),
        makeRealPairing(2, 3),
        makeRealPairing(2, 4),
        makeRealPairing(2, 5),
      ];

      const scheduled = assignDefaultTimesToPairings(pairings);
      const realMatches = scheduled.filter((p) => !p.isBye);
      const byeMatches = scheduled.filter((p) => p.isBye);

      expect(realMatches.map((p) => p.scheduledTime)).toEqual([
        "19:00",
        "20:00",
        "20:00",
        "21:00",
        "21:00",
      ]);
      expect(byeMatches).toHaveLength(1);
      expect(byeMatches[0].scheduledTime).toBeNull();
    });

    it("reinicia la secuencia de horarios por ronda en modo ALL y escala a 22:00 / 23:00 con 12+ equipos", () => {
      const round1 = Array.from({ length: 7 }, (_, i) => makeRealPairing(1, i + 1));
      const round2 = Array.from({ length: 5 }, (_, i) => makeRealPairing(2, i + 1));

      const scheduled = assignDefaultTimesToPairings([...round1, ...round2]);
      const r1Times = scheduled
        .filter((p) => p.roundNumber === 1)
        .map((p) => p.scheduledTime);
      const r2Times = scheduled
        .filter((p) => p.roundNumber === 2)
        .map((p) => p.scheduledTime);

      expect(r1Times).toEqual([
        "19:00",
        "20:00",
        "20:00",
        "21:00",
        "21:00",
        "22:00",
        "22:00",
      ]);
      expect(r2Times).toEqual(["19:00", "20:00", "20:00", "21:00", "21:00"]);
    });
  });

  describe("getDefaultPlayoffTime", () => {
    it("asigna horarios por defecto a Cuartos, Semifinales y Gran Final", () => {
      expect(getDefaultPlayoffTime("QUARTERFINAL", 1)).toBe("19:00");
      expect(getDefaultPlayoffTime("QUARTERFINAL", 2)).toBe("20:00");
      expect(getDefaultPlayoffTime("QUARTERFINAL", 3)).toBe("20:00");
      expect(getDefaultPlayoffTime("QUARTERFINAL", 4)).toBe("21:00");

      expect(getDefaultPlayoffTime("SEMIFINAL", 1)).toBe("20:00");
      expect(getDefaultPlayoffTime("SEMIFINAL", 2)).toBe("21:00");

      expect(getDefaultPlayoffTime("FINAL", 1)).toBe("20:00");
    });
  });

  describe("countMatchesInSlot & canAssignSlot", () => {
    it("permite hasta 2 partidos en el mismo horario, rechaza el 3ro y permite re-guardar el mismo partido", () => {
      expect(MAX_MATCHES_PER_SLOT).toBe(2);

      const roundMatches = [
        { id: "m1", isBye: false, scheduledTime: "19:00" },
        { id: "m2", isBye: false, scheduledTime: "20:00" },
        { id: "m3", isBye: false, scheduledTime: "20:00" },
        { id: "m4", isBye: false, scheduledTime: "21:00" },
        { id: "m5", isBye: true, scheduledTime: "20:00" }, // BYE debe ser ignorado
      ];

      // 19:00 tiene 1/2 -> permite otro partido (ej. m4)
      expect(countMatchesInSlot(roundMatches, "19:00")).toBe(1);
      expect(canAssignSlot(roundMatches, "19:00", "m4")).toBe(true);

      // 20:00 tiene 2/2 (m2 y m3; m5 es BYE) -> rechaza un 3ro (m4)
      expect(countMatchesInSlot(roundMatches, "20:00")).toBe(2);
      expect(canAssignSlot(roundMatches, "20:00", "m4")).toBe(false);
      expect(canAssignSlot(roundMatches, "20:00")).toBe(false);

      // Pero permite re-guardar el mismo partido que ya ocupa las 20:00 (m2 o m3)
      expect(countMatchesInSlot(roundMatches, "20:00", "m2")).toBe(1);
      expect(canAssignSlot(roundMatches, "20:00", "m2")).toBe(true);
      expect(canAssignSlot(roundMatches, "20:00", "m3")).toBe(true);

      // Limpiar horario siempre permitido; horario inválido siempre rechazado
      expect(canAssignSlot(roundMatches, null, "m4")).toBe(true);
      expect(canAssignSlot(roundMatches, "18:00", "m4")).toBe(false);
    });
  });

  describe("días por ronda y playoffs", () => {
    it("asigna Viernes..Lunes a Rondas 1..4 de Fase Suiza y continúa el ciclo", () => {
      expect(getSwissRoundDay(1)).toBe("Viernes");
      expect(getSwissRoundDay(2)).toBe("Sábado");
      expect(getSwissRoundDay(3)).toBe("Domingo");
      expect(getSwissRoundDay(4)).toBe("Lunes");
      expect(getSwissRoundDay(5)).toBe("Martes");
      expect(getSwissRoundDay(0)).toBeNull();
    });

    it("asigna Martes a Cuartos, Miércoles a Semifinales y Jueves a Gran Final", () => {
      expect(getPlayoffStageDay("QUARTERFINAL")).toBe("Martes");
      expect(getPlayoffStageDay("SEMIFINAL")).toBe("Miércoles");
      expect(getPlayoffStageDay("FINAL")).toBe("Jueves");
      expect(getPlayoffStageDay("SWISS")).toBeNull();

      expect(getMatchDay("SWISS", 1)).toBe("Viernes");
      expect(getMatchDay("SWISS", 4)).toBe("Lunes");
      expect(getMatchDay("QUARTERFINAL", 1)).toBe("Martes");
      expect(getMatchDay("SEMIFINAL", 2)).toBe("Miércoles");
      expect(getMatchDay("FINAL", 3)).toBe("Jueves");
    });

    it("formatea día y horario combinados para Fase Suiza y Playoffs", () => {
      expect(formatMatchSchedule("SWISS", 1, "19:00")).toBe("Viernes · 7:00 PM");
      expect(formatMatchSchedule("SWISS", 2, "20:00")).toBe("Sábado · 8:00 PM");
      expect(formatMatchSchedule("SWISS", 3, "21:00")).toBe("Domingo · 9:00 PM");
      expect(formatMatchSchedule("SWISS", 4, null)).toBe("Lunes · Sin horario");
      expect(formatMatchSchedule("QUARTERFINAL", 1, "19:00")).toBe("Martes · 7:00 PM");
      expect(formatMatchSchedule("SEMIFINAL", 2, "20:00")).toBe("Miércoles · 8:00 PM");
      expect(formatMatchSchedule("FINAL", 3, "20:00")).toBe("Jueves · 8:00 PM");
    });
  });
});
