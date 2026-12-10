import Link from "next/link";
import { ArrowLeft, SearchX, Trophy } from "lucide-react";

export default function TournamentNotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#070b14] px-4 py-16 text-slate-100">
      <div className="w-full max-w-md rounded-2xl border border-slate-800/90 bg-slate-950/90 p-8 text-center shadow-2xl shadow-black/50">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
          <SearchX className="h-8 w-8" />
        </div>

        <p className="font-mono text-xs font-bold uppercase tracking-widest text-amber-400">
          Error 404
        </p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white">
          Torneo no encontrado
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          El enlace público que intentaste abrir no corresponde a ningún torneo
          activo o fue eliminado. Verifica la URL o consulta el listado general.
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-500/50 bg-amber-500/15 px-4 py-2.5 text-sm font-bold text-amber-200 transition hover:bg-amber-500/25"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Ver torneos públicos</span>
          </Link>
        </div>

        <div className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-500">
          <Trophy className="h-3.5 w-3.5 text-amber-500/70" />
          <span>Torneo LoL — Formato Suizo &amp; Playoffs</span>
        </div>
      </div>
    </main>
  );
}
