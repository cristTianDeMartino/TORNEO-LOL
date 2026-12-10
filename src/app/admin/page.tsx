import { redirect } from "next/navigation";
import { getCurrentAdminSession } from "@/lib/auth";
import { getPublicTournaments } from "@/lib/tournamentData";
import AdminDashboardClient from "@/components/admin/AdminDashboardClient";
import type { TournamentDTO } from "@/types/tournament";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await getCurrentAdminSession();
  if (!session) {
    redirect("/admin/login?next=/admin");
  }

  let initialTournaments: TournamentDTO[] = [];
  try {
    initialTournaments = await getPublicTournaments();
  } catch (error) {
    console.error("Error cargando torneos iniciales en /admin:", error);
  }

  return (
    <AdminDashboardClient
      initialTournaments={initialTournaments}
      adminName={session.username}
    />
  );
}
