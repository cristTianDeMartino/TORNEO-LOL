export interface ParsedDurationResult {
  valid: boolean;
  value: number | null;
  fromClockFormat: boolean;
  error?: string;
}

/**
 * Parsea la duración ingresada por el admin en formato decimal ("32.5", "32,5")
 * o en formato reloj mm:ss ("32:30" -> 32.5 minutos).
 */
export function parseDurationMinutes(raw: string): ParsedDurationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      valid: false,
      value: null,
      fromClockFormat: false,
      error: "Ingresa la duración de la partida (ej. 32.5 o 32:30).",
    };
  }

  if (trimmed.includes(":")) {
    const match = trimmed.match(/^(\d+)\s*:\s*(\d{1,2})$/);
    if (!match) {
      return {
        valid: false,
        value: null,
        fromClockFormat: true,
        error: "Usa formato mm:ss válido (ej. 32:30).",
      };
    }

    const minutes = Number(match[1]);
    const seconds = Number(match[2]);
    if (!Number.isFinite(minutes) || !Number.isFinite(seconds) || seconds >= 60) {
      return {
        valid: false,
        value: null,
        fromClockFormat: true,
        error: "Los segundos deben estar entre 00 y 59.",
      };
    }

    const decimal = Math.round((minutes + seconds / 60) * 10000) / 10000;
    if (decimal <= 0) {
      return {
        valid: false,
        value: null,
        fromClockFormat: true,
        error: "La duración debe ser mayor a 0 minutos.",
      };
    }

    return {
      valid: true,
      value: decimal,
      fromClockFormat: true,
    };
  }

  const normalized = trimmed.replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    return {
      valid: false,
      value: null,
      fromClockFormat: false,
      error: "Formato inválido. Usa minutos decimales (32.5) o mm:ss (32:30).",
    };
  }

  const numeric = Number(normalized);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return {
      valid: false,
      value: null,
      fromClockFormat: false,
      error: "La duración debe ser mayor a 0 minutos.",
    };
  }

  return {
    valid: true,
    value: Math.round(numeric * 10000) / 10000,
    fromClockFormat: false,
  };
}

export function formatMinutes(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "—";
  }
  return `${value.toFixed(2)} min`;
}

export function formatDurationForInput(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "";
  }
  // Evita ceros decimales innecesarios (ej. 32.50 -> "32.5", 30.00 -> "30")
  return String(Math.round(value * 100) / 100);
}
