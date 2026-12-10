import { NextResponse } from "next/server";
import { getCurrentAdminSession } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  deleteTeamAvatar,
  MAX_TEAM_AVATAR_BYTES,
  TeamAvatarValidationError,
  uploadTeamAvatar,
} from "@/lib/teamAvatarStorage";
import { serializeTeam } from "@/lib/tournamentData";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const { id } = await context.params;
    const teamId = id?.trim();

    if (!teamId) {
      return NextResponse.json(
        { error: "ID de equipo inválido" },
        { status: 400 }
      );
    }

    const avatar = await prisma.teamAvatar.findUnique({
      where: { teamId },
      select: {
        mimeType: true,
        data: true,
      },
    });

    if (!avatar) {
      return NextResponse.json(
        { error: "Avatar no encontrado" },
        { status: 404 }
      );
    }

    return new NextResponse(new Uint8Array(avatar.data), {
      status: 200,
      headers: {
        "Content-Type": avatar.mimeType,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Error obteniendo avatar de equipo:", error);
    return NextResponse.json(
      { error: "Error interno al obtener el avatar del equipo" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    const session = await getCurrentAdminSession();
    if (!session) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const { id } = await context.params;
    const teamId = id?.trim();

    if (!teamId) {
      return NextResponse.json(
        { error: "ID de equipo inválido" },
        { status: 400 }
      );
    }

    const existingTeam = await prisma.team.findUnique({
      where: { id: teamId },
    });

    if (!existingTeam) {
      return NextResponse.json(
        { error: "Equipo no encontrado" },
        { status: 404 }
      );
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        { error: "Solicitud inválida: se esperaba multipart/form-data" },
        { status: 400 }
      );
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Debes adjuntar un archivo de imagen en el campo 'file'." },
        { status: 400 }
      );
    }

    if (file.size === 0) {
      return NextResponse.json(
        { error: "El archivo de imagen está vacío." },
        { status: 400 }
      );
    }

    if (file.size > MAX_TEAM_AVATAR_BYTES) {
      return NextResponse.json(
        { error: "La imagen excede el tamaño máximo permitido de 4 MB." },
        { status: 413 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const fileBuffer = Buffer.from(arrayBuffer);

    const { logoUrl, storage } = await uploadTeamAvatar(
      teamId,
      fileBuffer,
      file.type
    );

    const updated = await prisma.team.update({
      where: { id: teamId },
      data: { logoUrl },
    });

    return NextResponse.json(
      {
        team: serializeTeam(updated),
        logoUrl,
        storage,
      },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof TeamAvatarValidationError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }

    console.error("Error subiendo avatar de equipo:", error);
    return NextResponse.json(
      { error: "No se pudo guardar la foto del equipo" },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const session = await getCurrentAdminSession();
    if (!session) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const { id } = await context.params;
    const teamId = id?.trim();

    if (!teamId) {
      return NextResponse.json(
        { error: "ID de equipo inválido" },
        { status: 400 }
      );
    }

    const existingTeam = await prisma.team.findUnique({
      where: { id: teamId },
    });

    if (!existingTeam) {
      return NextResponse.json(
        { error: "Equipo no encontrado" },
        { status: 404 }
      );
    }

    await deleteTeamAvatar(teamId, existingTeam.logoUrl);

    const updated = await prisma.team.update({
      where: { id: teamId },
      data: { logoUrl: null },
    });

    return NextResponse.json(
      {
        team: serializeTeam(updated),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Error eliminando avatar de equipo:", error);
    return NextResponse.json(
      { error: "No se pudo eliminar la foto del equipo" },
      { status: 500 }
    );
  }
}
