import { NextResponse } from "next/server";
import { getTournamentDashboardBySlug } from "@/lib/tournamentData";
import type {
  ApiErrorResponse,
  TournamentStandingsResponse,
} from "@/types/tournament";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const dashboard = await getTournamentDashboardBySlug(id);

    if (!dashboard) {
      return NextResponse.json<ApiErrorResponse>(
        { error: "Torneo no encontrado" },
        { status: 404 }
      );
    }

    return NextResponse.json<TournamentStandingsResponse>(dashboard, {
      status: 200,
    });
  } catch (error) {
    console.error("Error en GET /api/tournaments/[id]/standings:", error);
    return NextResponse.json<ApiErrorResponse>(
      { error: "Error interno al calcular la clasificación del torneo" },
      { status: 500 }
    );
  }
}
