import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PublicTournamentDashboard from "@/components/PublicTournamentDashboard";
import { getTournamentDashboardBySlug } from "@/lib/tournamentData";

export const dynamic = "force-dynamic";

interface TournamentPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: TournamentPageProps): Promise<Metadata> {
  const { slug } = await params;
  const dashboard = await getTournamentDashboardBySlug(slug);

  if (!dashboard) {
    return {
      title: "Torneo no encontrado — Torneo LoL",
    };
  }

  return {
    title: `${dashboard.tournament.name} — Torneo LoL`,
    description: `Tabla de clasificación, rondas suizas y llaves Playoffs Top 8 de ${dashboard.tournament.name}.`,
  };
}

export default async function PublicTournamentPage({
  params,
}: TournamentPageProps) {
  const { slug } = await params;
  const dashboard = await getTournamentDashboardBySlug(slug);

  if (!dashboard) {
    notFound();
  }

  return <PublicTournamentDashboard initialData={dashboard} />;
}
