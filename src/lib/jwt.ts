import { SignJWT } from "jose/jwt/sign";
import { jwtVerify } from "jose/jwt/verify";
import type { AdminSessionPayload } from "@/types/tournament";

export const AUTH_COOKIE_NAME = "torneo_lol_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 días

const DEV_FALLBACK_SECRET =
  "torneo-lol-dev-only-jwt-secret-change-me-in-production";

function getJwtSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET?.trim();

  if (secret && secret.length > 0) {
    return new TextEncoder().encode(secret);
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "La variable de entorno JWT_SECRET es obligatoria en producción."
    );
  }

  return new TextEncoder().encode(DEV_FALLBACK_SECRET);
}

/**
 * Firma un JWT (HS256) válido por 7 días para sesiones de Admin.
 * Compatible con Edge Runtime (solo utiliza `jose`).
 */
export async function signAdminToken(
  payload: AdminSessionPayload
): Promise<string> {
  const secretKey = getJwtSecretKey();

  return new SignJWT({
    email: payload.email,
    name: payload.name,
    role: payload.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secretKey);
}

/**
 * Verifica firma y claims de un JWT de sesión Admin.
 * Retorna `null` si el token es inválido, expiró o no cumple los claims esperados.
 * Compatible con Edge Runtime (solo utiliza `jose`).
 */
export async function verifyAdminToken(
  token: string
): Promise<AdminSessionPayload | null> {
  if (!token || typeof token !== "string") {
    return null;
  }

  try {
    const secretKey = getJwtSecretKey();
    const { payload } = await jwtVerify(token, secretKey, {
      algorithms: ["HS256"],
    });

    if (
      typeof payload.sub !== "string" ||
      payload.sub.length === 0 ||
      typeof payload.email !== "string" ||
      payload.email.length === 0 ||
      typeof payload.name !== "string" ||
      payload.name.length === 0 ||
      payload.role !== "ADMIN"
    ) {
      return null;
    }

    return {
      sub: payload.sub,
      email: payload.email,
      name: payload.name,
      role: "ADMIN",
    };
  } catch {
    return null;
  }
}
