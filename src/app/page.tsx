import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  GitBranch,
  Layers,
  Lock,
  Shield,
  Swords,
  Trophy,
  Users,
} from "lucide-react";
import { getPublicTournaments } from "@/lib/tournamentData";
import type { TournamentDTO, TournamentStatus } from "@/types/tournament";

export const dynamic = "force-dynamic";

const STATUS_BADGE: Record<
  TournamentStatus,
  { label: string; code: TournamentStatus; badgeClass: string; dotClass: string }
> = {
  DRAFT: {
    label: "En Preparación",
    code: "DRAFT",
    badgeClass: "border-slate-700 bg-slate-800/80 text-slate-300",
    dotClass: "bg-slate-400",
  },
  SWISS: {
    label: "Fase Suiza",
    code: "SWISS",
    badgeClass: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
    dotClass: "bg-emerald-400 animate-pulse",
  },
  PLAYOFFS: {
    label: "Playoffs Top 8",
    code: "PLAYOFFS",
    badgeClass: "border-amber-500/45 bg-amber-500/15 text-amber-300",
    dotClass: "bg-amber-400 animate-pulse",
  },
  FINISHED: {
    label: "Finalizado",
    code: "FINISHED",
    badgeClass: "border-sky-500/40 bg-sky-500/15 text-sky-300",
    dotClass: "bg-sky-400",
  },
};

function selectFeaturedTournament(
  tournaments: TournamentDTO[]
): TournamentDTO | null {
  if (tournaments.length === 0) {
    return null;
  }
  const active = tournaments.find(
    (t) => t.status === "PLAYOFFS" || t.status === "SWISS"
  );
  return active ?? tournaments[0];
}

function formatCreatedDate(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat("es-MX", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(isoDate));
  } catch {
    return "";
  }
}

export default async function HomePage() {
  let tournaments: TournamentDTO[] = [];
  let loadError = false;

  try {
    tournaments = await getPublicTournaments();
  } catch (error) {
    console.error("Error cargando torneos públicos en /:", error);
    loadError = true;
  }

  const featured = selectFeaturedTournament(tournaments);

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#070b14] text-slate-100">
      {/* Glow ambiental */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-0 overflow-hidden"
      >
        <div className="absolute -top-44 left-1/2 h-[28rem] w-[52rem] -translate-x-1/2 rounded-full bg-amber-500/10 blur-[130px]" />
        <div className="absolute bottom-0 right-0 h-80 w-80 rounded-full bg-emerald-500/5 blur-[120px]" />
      </div>

      {/* Header */}
      <header className="relative z-10 border-b border-slate-800/80 bg-slate-950/75 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/15 text-amber-400 shadow-sm shadow-amber-500/15">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold tracking-tight text-white sm:text-base">
                Torneo LoL
              </p>
              <p className="text-[11px] font-medium text-slate-400">
                Formato Suizo · Playoffs Top 8
              </p>
            </div>
          </div>

          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs font-semibold text-slate-400 transition hover:border-amber-500/40 hover:text-amber-200"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Admin</span>
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        {/* Hero principal */}
        {featured ? (
          <section
            aria-label="Torneo destacado"
            className="relative overflow-hidden rounded-3xl border border-amber-500/35 bg-gradient-to-br from-slate-900/95 via-slate-950/95 to-amber-950/25 p-6 shadow-2xl shadow-black/50 sm:p-8 lg:p-10"
          >
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-2xl space-y-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                    Torneo Destacado
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                      STATUS_BADGE[featured.status].badgeClass
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        STATUS_BADGE[featured.status].dotClass
                      }`}
                    />
                    {STATUS_BADGE[featured.status].label}
                  </span>
                </div>

                <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl">
                  {featured.name}
                </h1>

                <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
                  Sigue en vivo la tabla de clasificación, los enfrentamientos de
                  cada ronda suiza, la duración de partidas y el árbol oficial de
                  Playoffs Top 8 sin necesidad de iniciar sesión.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href={`/t/${featured.slug}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-amber-400/60 bg-amber-500 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-400"
                  >
                    <span>Ver Torneo en Vivo</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <span className="font-mono text-xs text-slate-400">
                    /t/{featured.slug}
                  </span>
                </div>
              </div>

              {/* Tarjeta de resumen del torneo destacado */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:w-72 lg:grid-cols-1">
                <div className="rounded-2xl border border-slate-800/90 bg-slate-950/80 px-4 py-3.5">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Users className="h-4 w-4 text-amber-400" />
                    <span>Equipos inscritos</span>
                  </div>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-white">
                    {featured._count?.teams ?? 0}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-800/90 bg-slate-950/80 px-4 py-3.5">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <Layers className="h-4 w-4 text-emerald-400" />
                    <span>Progreso Suizo</span>
                  </div>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-white">
                    {featured.currentRound}
                    <span className="text-base font-semibold text-slate-500">
                      {" "}
                      / {featured.totalRounds} rondas
                    </span>
                  </p>
                </div>

                <div className="col-span-2 rounded-2xl border border-slate-800/90 bg-slate-950/80 px-4 py-3.5 sm:col-span-1">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <GitBranch className="h-4 w-4 text-amber-400" />
                    <span>Fase Final</span>
                  </div>
                  <p className="mt-1 text-base font-extrabold text-amber-300">
                    Playoffs Top 8
                  </p>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <section className="rounded-3xl border border-slate-800/90 bg-slate-950/85 px-6 py-16 text-center shadow-2xl shadow-black/40">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <Swords className="h-8 w-8" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {loadError
                ? "Torneos temporalmente no disponibles"
                : "Aún no hay torneos públicos creados"}
            </h1>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-slate-400">
              {loadError
                ? "No fue posible conectar con la base de datos en este momento. Intenta recargar la página en unos segundos."
                : "Cuando la administración cree el primer torneo de League of Legends (Formato Suizo + Playoffs Top 8), aparecerá automáticamente aquí."}
            </p>
            <div className="mt-6">
              <Link
                href="/admin"
                className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-sm font-bold text-amber-200 transition hover:bg-amber-500/25"
              >
                <Lock className="h-4 w-4" />
                <span>Ir al panel de administración</span>
              </Link>
            </div>
          </section>
        )}

        {/* Listado de torneos públicos */}
        {tournaments.length > 0 && (
          <section aria-label="Torneos públicos disponibles" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-white sm:text-xl">
                  Torneos Públicos
                </h2>
                <p className="text-xs text-slate-400">
                  Selecciona un torneo para consultar clasificación, rondas y
                  llaves.
                </p>
              </div>
              <span className="rounded-full border border-slate-800 bg-slate-900 px-3 py-1 font-mono text-xs font-semibold text-slate-300">
                {tournaments.length}{" "}
                {tournaments.length === 1 ? "torneo" : "torneos"}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {tournaments.map((tournament) => {
                const badge = STATUS_BADGE[tournament.status];
                const teamCount = tournament._count?.teams ?? 0;
                const progressPct =
                  tournament.totalRounds > 0
                    ? Math.min(
                        100,
                        Math.round(
                          (tournament.currentRound / tournament.totalRounds) *
                            100
                        )
                      )
                    : 0;

                return (
                  <Link
                    key={tournament.id}
                    href={`/t/${tournament.slug}`}
                    className="group flex flex-col justify-between rounded-2xl border border-slate-800/90 bg-slate-950/85 p-5 shadow-xl shadow-black/30 transition hover:-translate-y-0.5 hover:border-amber-500/45 hover:bg-slate-900/80"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.badgeClass}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${badge.dotClass}`}
                          />
                          {badge.label}
                        </span>
                        <span className="font-mono text-[10px] font-semibold uppercase text-slate-500">
                          {badge.code}
                        </span>
                      </div>

                      <h3 className="mt-3 text-lg font-bold text-slate-100 transition group-hover:text-amber-300">
                        {tournament.name}
                      </h3>

                      <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                        <div className="rounded-xl border border-slate-800/80 bg-slate-900/70 px-3 py-2">
                          <span className="text-[11px] text-slate-400">
                            Equipos
                          </span>
                          <p className="mt-0.5 flex items-center gap-1.5 font-mono text-sm font-bold text-slate-100">
                            <Users className="h-3.5 w-3.5 text-amber-400" />
                            {teamCount}
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-800/80 bg-slate-900/70 px-3 py-2">
                          <span className="text-[11px] text-slate-400">
                            Rondas Suizas
                          </span>
                          <p className="mt-0.5 font-mono text-sm font-bold text-slate-100">
                            {tournament.currentRound} / {tournament.totalRounds}
                          </p>
                        </div>
                      </div>

                      {/* Barra de progreso de rondas */}
                      <div className="mt-3.5">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-slate-800/80 pt-3.5 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-slate-500">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatCreatedDate(tournament.createdAt)}
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold text-amber-300 transition group-hover:translate-x-0.5">
                        Abrir tablero
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="relative z-10 mt-12 border-t border-slate-800/70 bg-slate-950/60">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <Shield className="h-3.5 w-3.5 text-amber-400/80" />
            <span>
              Plataforma de Torneo League of Legends · Formato Suizo &amp;
              Playoffs Top 8
            </span>
          </div>
          <Link
            href="/admin"
            className="text-slate-500 transition hover:text-amber-300"
          >
            Panel de administración
          </Link>
        </div>
      </footer>
    </div>
  );
}
