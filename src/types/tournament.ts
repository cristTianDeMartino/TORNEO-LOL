/**
 * Contratos de tipos compartidos para la Plataforma de Torneo LoL
 * (Formato Suizo + Playoffs Top 8).
 *
 * REGLA CRÍTICA DE NEGOCIO (RF-09):
 * Criterios de ordenamiento de la tabla de clasificación:
 *  1. Victorias totales (DESC) — incluye victorias por BYE.
 *  2. Enfrentamiento directo (Head-to-Head) — cuando empatan exactamente 2 equipos y jugaron entre sí.
 *  3. Promedio de minutos de TODAS las partidas reales jugadas (ASC, menor es mejor) —
 *     suma de durationMinutes de todas las partidas reales (victorias + derrotas)
 *     dividido entre total de partidas reales jugadas, excluyendo estrictamente rondas de BYE.
 */

// ============================================================================
// 1. Enums / Tipos literales alineados con Prisma Schema
// ============================================================================

export type TournamentStatus = "DRAFT" | "SWISS" | "PLAYOFFS" | "FINISHED";

export type MatchStage = "SWISS" | "QUARTERFINAL" | "SEMIFINAL" | "FINAL";

export type PlayoffStage = Exclude<MatchStage, "SWISS">;

export type MatchStatus = "PENDING" | "COMPLETED";

// ============================================================================
// 2. Entidades serializables (DTOs de API / Frontend)
// ============================================================================

export interface AdminDTO {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface AdminSessionPayload {
  sub: string; // Admin ID
  email: string;
  name: string;
  role: "ADMIN";
}

export interface PlayerDTO {
  id: string;
  teamId: string;
  nickname: string;
  riotTag: string;
  role: string | null;
  sortOrder: number;
}

export interface TeamDTO {
  id: string;
  tournamentId: string;
  name: string;
  tag: string | null;
  logoUrl: string | null;
  hadBye: boolean;
  players?: PlayerDTO[];
}

export interface MatchDTO {
  id: string;
  tournamentId: string;
  stage: MatchStage;
  roundNumber: number;
  bracketPosition: number | null;
  teamAId: string | null;
  teamA?: TeamDTO | null;
  teamBId: string | null;
  teamB?: TeamDTO | null;
  isBye: boolean;
  winnerId: string | null;
  winner?: TeamDTO | null;
  scoreA: number | null;
  scoreB: number | null;
  durationMinutes: number | null;
  scheduledTime: string | null;
  status: MatchStatus;
}

export interface TournamentDTO {
  id: string;
  name: string;
  slug: string;
  totalRounds: number;
  currentRound: number;
  status: TournamentStatus;
  createdAt: string;
  _count?: {
    teams: number;
    matches: number;
  };
}

export interface TournamentDetailDTO extends TournamentDTO {
  teams: TeamDTO[];
  matches: MatchDTO[];
}

// ============================================================================
// 3. Contratos del Motor Suizo, Standings y Playoffs (Core Backend)
// ============================================================================

export interface EngineTeamInput {
  id: string;
  name: string;
  tag?: string | null;
  logoUrl?: string | null;
  hadBye: boolean;
}

export interface EngineMatchInput {
  id?: string;
  stage: MatchStage;
  roundNumber: number;
  bracketPosition?: number | null;
  teamAId: string | null;
  teamBId: string | null;
  isBye: boolean;
  winnerId: string | null;
  scoreA?: number | null;
  scoreB?: number | null;
  durationMinutes: number | null;
  status: MatchStatus;
}

export interface StandingRow {
  rank: number;
  teamId: string;
  teamName: string;
  teamTag: string | null;
  teamLogoUrl?: string | null;
  /** Victorias totales en fase Suiza (incluye +1 victoria por BYE). */
  wins: number;
  /** Derrotas totales en partidas reales de fase Suiza. */
  losses: number;
  /** Total de partidas reales completadas en fase Suiza (excluye estrictamente BYEs). */
  playedMatches: number;
  /** Suma de minutos de TODAS las partidas reales jugadas (victorias + derrotas, excluye BYEs). */
  totalMinutes: number;
  /**
   * Promedio de minutos por partida real jugada (totalMinutes / playedMatches).
   * Menor promedio = mejor posición. Es null si playedMatches === 0 (se ordena al final).
   */
  avgMinutes: number | null;
  /** Indica si el equipo ya recibió su único BYE permitido en el torneo. */
  hadBye: boolean;
  /** true si el equipo está dentro del Top 8 clasificatorio a Playoffs. */
  qualifiedTop8: boolean;
}

export interface SwissPairing {
  roundNumber: number;
  teamAId: string;
  /** null cuando isBye === true */
  teamBId: string | null;
  isBye: boolean;
  /** Si isBye === true, se asigna automáticamente teamAId */
  winnerId: string | null;
  /** "COMPLETED" si isBye === true, "PENDING" en caso contrario */
  status: MatchStatus;
  /** Horario sugerido/asignado ("19:00" .. "23:00"), null si es BYE */
  scheduledTime?: string | null;
}

export interface PlayoffMatch {
  stage: PlayoffStage;
  /** 1 = Cuartos, 2 = Semifinales, 3 = Gran Final */
  roundNumber: 1 | 2 | 3;
  /** 1..4 en Cuartos, 1..2 en Semifinales, 1 en Final */
  bracketPosition: number;
  teamAId: string | null;
  teamBId: string | null;
  seedA?: number | null;
  seedB?: number | null;
  winnerId?: string | null;
  scoreA?: number | null;
  scoreB?: number | null;
  status: MatchStatus;
}

export interface PlayoffAdvancementTarget {
  nextStage: "SEMIFINAL" | "FINAL";
  nextRoundNumber: 2 | 3;
  nextBracketPosition: number;
  slot: "teamAId" | "teamBId";
}

// ============================================================================
// 4. Payloads de API (Request / Response)
// ============================================================================

export interface ApiErrorResponse {
  error: string;
  details?: string;
}

// --- Auth & Admin Users ---

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  admin: AdminDTO;
}

export interface CreateAdminRequest {
  name: string;
  email: string;
  password: string;
}

export interface CreateAdminResponse {
  admin: AdminDTO;
}

export interface AdminListResponse {
  admins: AdminDTO[];
}

// --- Tournaments ---

export interface CreateTournamentRequest {
  name: string;
  slug?: string;
  totalRounds?: number; // Por defecto 5
}

export interface CreateTournamentResponse {
  tournament: TournamentDTO;
}

export interface TournamentListResponse {
  tournaments: TournamentDTO[];
}

// --- Teams ---

export interface CreateTeamRequest {
  name: string;
  tag?: string | null;
}

export interface UpdateTeamRequest {
  teamId?: string;
  name?: string;
  tag?: string | null;
}

export interface TeamResponse {
  team: TeamDTO;
}

export interface PlayerInput {
  nickname: string;
  riotTag: string;
  role?: string | null;
}

export interface UpdateTeamPlayersRequest {
  players: PlayerInput[];
}

export interface TeamPlayersResponse {
  teamId: string;
  players: PlayerDTO[];
}

// --- Rounds & Playoffs Generation ---

export interface GenerateRoundResponse {
  tournament: TournamentDTO;
  roundNumber: number;
  matches: MatchDTO[];
}

export interface GeneratePlayoffsResponse {
  tournament: TournamentDTO;
  matches: MatchDTO[];
}

// --- Match Result Capture ---

export interface UpdateMatchRequest {
  /** Requerido cuando se captura resultado; opcional si solo se actualiza `scheduledTime` */
  winnerId?: string;
  /** Requerido en fase Suiza (> 0) al capturar resultado. Opcional en Playoffs. */
  durationMinutes?: number | null;
  /** Opcional para series Bo1 / Bo3 / Bo5 en Playoffs */
  scoreA?: number | null;
  scoreB?: number | null;
  /** Horario asignado ("19:00" .. "23:00" o null). Máximo 2 partidos por horario en la misma ronda. */
  scheduledTime?: string | null;
}

export interface UpdateMatchResponse {
  match: MatchDTO;
  advancedMatch?: MatchDTO | null;
  tournamentStatus?: TournamentStatus;
}

// --- Public Standings & Dashboard ---

export interface TournamentStandingsResponse {
  tournament: TournamentDTO;
  teams: TeamDTO[];
  standings: StandingRow[];
  swissMatches: MatchDTO[];
  playoffMatches: MatchDTO[];
  /** Mapa rápido teamId -> seed (1..8) calculado al finalizar Suizo */
  seeds?: Record<string, number>;
}
