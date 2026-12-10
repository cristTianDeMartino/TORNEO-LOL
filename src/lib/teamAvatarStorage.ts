import prisma from "@/lib/prisma";

export const TEAM_AVATAR_BUCKET = "team-logos";
export const MAX_TEAM_AVATAR_BYTES = 4 * 1024 * 1024; // 4 MB

export const ALLOWED_TEAM_AVATAR_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
] as const;

export type AllowedTeamAvatarMimeType =
  (typeof ALLOWED_TEAM_AVATAR_MIME_TYPES)[number];

export type TeamAvatarStorageMode = "supabase-storage" | "supabase-db";

export interface UploadTeamAvatarResult {
  logoUrl: string;
  storage: TeamAvatarStorageMode;
}

const MIME_TO_EXTENSION: Record<AllowedTeamAvatarMimeType, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

export class TeamAvatarValidationError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "TeamAvatarValidationError";
    this.statusCode = statusCode;
  }
}

function isAllowedMimeType(value: string): value is AllowedTeamAvatarMimeType {
  return (ALLOWED_TEAM_AVATAR_MIME_TYPES as readonly string[]).includes(value);
}

function detectMimeTypeFromMagicBytes(
  buffer: Buffer
): AllowedTeamAvatarMimeType | null {
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }

  // GIF: GIF87a or GIF89a
  if (
    buffer.length >= 6 &&
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return "image/gif";
  }

  // WEBP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

export function validateTeamAvatarFile(
  fileBuffer: Buffer,
  mimeType: string
): { mimeType: AllowedTeamAvatarMimeType; ext: string } {
  const normalizedMime = mimeType.trim().toLowerCase();

  if (!isAllowedMimeType(normalizedMime)) {
    throw new TeamAvatarValidationError(
      "Formato de imagen no permitido. Usa PNG, JPG, WEBP o GIF.",
      400
    );
  }

  if (fileBuffer.length === 0) {
    throw new TeamAvatarValidationError(
      "El archivo de imagen está vacío.",
      400
    );
  }

  if (fileBuffer.length > MAX_TEAM_AVATAR_BYTES) {
    throw new TeamAvatarValidationError(
      "La imagen excede el tamaño máximo permitido de 4 MB.",
      413
    );
  }

  const detectedMime = detectMimeTypeFromMagicBytes(fileBuffer);
  if (!detectedMime || detectedMime !== normalizedMime) {
    throw new TeamAvatarValidationError(
      "El contenido del archivo no coincide con una imagen válida (PNG, JPG, WEBP o GIF).",
      400
    );
  }

  return {
    mimeType: detectedMime,
    ext: MIME_TO_EXTENSION[detectedMime],
  };
}

function getSupabaseStorageConfig(): {
  supabaseUrl: string;
  serviceRoleKey: string;
} | null {
  const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "") || "";
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";

  if (!supabaseUrl || !serviceRoleKey) {
    return null;
  }

  return { supabaseUrl, serviceRoleKey };
}

export async function uploadTeamAvatar(
  teamId: string,
  fileBuffer: Buffer,
  mimeType: string
): Promise<UploadTeamAvatarResult> {
  const validated = validateTeamAvatarFile(fileBuffer, mimeType);
  const timestamp = Date.now();
  const storageConfig = getSupabaseStorageConfig();

  // Ruta primaria: Supabase Storage (bucket público team-logos)
  if (storageConfig) {
    const objectPath = `${teamId}/${timestamp}.${validated.ext}`;
    const uploadUrl = `${storageConfig.supabaseUrl}/storage/v1/object/${TEAM_AVATAR_BUCKET}/${objectPath}`;

    const response = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${storageConfig.serviceRoleKey}`,
        apikey: storageConfig.serviceRoleKey,
        "x-upsert": "true",
        "Content-Type": validated.mimeType,
      },
      body: new Uint8Array(fileBuffer),
    });

    if (!response.ok) {
      const details = await response.text().catch(() => "");
      throw new Error(
        `Error subiendo imagen a Supabase Storage (${response.status}): ${details}`
      );
    }

    // Limpiar cualquier avatar viejo guardado previamente en PostgreSQL
    await prisma.teamAvatar.deleteMany({
      where: { teamId },
    });

    const publicUrl = `${storageConfig.supabaseUrl}/storage/v1/object/public/${TEAM_AVATAR_BUCKET}/${objectPath}`;
    return {
      logoUrl: publicUrl,
      storage: "supabase-storage",
    };
  }

  // Ruta automática: Supabase PostgreSQL (tabla TeamAvatar)
  const binaryData = new Uint8Array(fileBuffer);
  await prisma.teamAvatar.upsert({
    where: { teamId },
    create: {
      teamId,
      mimeType: validated.mimeType,
      data: binaryData,
    },
    update: {
      mimeType: validated.mimeType,
      data: binaryData,
    },
  });

  return {
    logoUrl: `/api/teams/${teamId}/avatar?v=${timestamp}`,
    storage: "supabase-db",
  };
}

export async function deleteTeamAvatar(
  teamId: string,
  currentLogoUrl: string | null
): Promise<void> {
  // 1. Eliminar registro en PostgreSQL (si existe)
  await prisma.teamAvatar.deleteMany({
    where: { teamId },
  });

  // 2. Si pertenece a Supabase Storage y tenemos service role key, eliminar objeto del bucket
  if (!currentLogoUrl) {
    return;
  }

  const storageConfig = getSupabaseStorageConfig();
  if (!storageConfig) {
    return;
  }

  const publicPrefix = `${storageConfig.supabaseUrl}/storage/v1/object/public/${TEAM_AVATAR_BUCKET}/`;
  if (!currentLogoUrl.startsWith(publicPrefix)) {
    return;
  }

  const rawObjectPath = currentLogoUrl
    .slice(publicPrefix.length)
    .split(/[?#]/)[0]
    ?.trim();

  if (!rawObjectPath || rawObjectPath.includes("..")) {
    return;
  }

  try {
    const deleteUrl = `${storageConfig.supabaseUrl}/storage/v1/object/${TEAM_AVATAR_BUCKET}/${rawObjectPath}`;
    const response = await fetch(deleteUrl, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${storageConfig.serviceRoleKey}`,
        apikey: storageConfig.serviceRoleKey,
      },
    });

    if (!response.ok && response.status !== 404) {
      const details = await response.text().catch(() => "");
      console.warn(
        `No se pudo eliminar el objeto antiguo de Supabase Storage (${response.status}): ${details}`
      );
    }
  } catch (error) {
    console.warn("Error eliminando avatar antiguo en Supabase Storage:", error);
  }
}
