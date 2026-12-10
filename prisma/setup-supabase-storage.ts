import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

function loadEnvFileIfNeeded() {
  if (process.env.DATABASE_URL && process.env.DIRECT_URL) {
    return;
  }

  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) {
    return;
  }

  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) {
      continue;
    }

    const key = trimmed.slice(0, eqIndex).trim();
    if (!key || process.env[key] !== undefined) {
      continue;
    }

    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    process.env[key] = value;
  }
}

loadEnvFileIfNeeded();

const connectionUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;

const prisma = new PrismaClient(
  connectionUrl
    ? {
        datasources: {
          db: {
            url: connectionUrl,
          },
        },
      }
    : undefined
);

const BUCKET_ID = "team-logos";
const POLICY_NAME = "Public read access for team-logos";
const RLS_TABLES = ["Admin", "Tournament", "Team", "Match", "TeamAvatar"] as const;

interface BucketRow {
  id: string;
  name: string;
  public: boolean;
  file_size_limit: bigint | number | null;
  allowed_mime_types: string[] | null;
}

interface PolicyRow {
  policyname: string;
}

interface TableRlsRow {
  tablename: string;
  rowsecurity: boolean;
}

async function main() {
  console.log("Conectando a Supabase PostgreSQL para configurar Storage y RLS...");

  // 1. Crear o actualizar de forma idempotente el bucket público 'team-logos'
  await prisma.$executeRawUnsafe(`
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      '${BUCKET_ID}',
      '${BUCKET_ID}',
      true,
      5242880,
      ARRAY['image/png','image/jpeg','image/webp','image/gif']::text[]
    )
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;
  `);
  console.log(`Bucket '${BUCKET_ID}' creado/actualizado en storage.buckets.`);

  // 2. Crear de forma idempotente política SELECT pública en storage.objects para 'team-logos'
  const existingPolicies = await prisma.$queryRawUnsafe<PolicyRow[]>(
    `
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'storage'
        AND tablename = 'objects'
        AND policyname = $1;
    `,
    POLICY_NAME
  );

  if (existingPolicies.length === 0) {
    await prisma.$executeRawUnsafe(`
      CREATE POLICY "${POLICY_NAME}"
      ON storage.objects
      FOR SELECT
      USING (bucket_id = '${BUCKET_ID}');
    `);
    console.log(`Política SELECT pública '${POLICY_NAME}' creada en storage.objects.`);
  } else {
    console.log(`Política SELECT pública '${POLICY_NAME}' ya existía en storage.objects.`);
  }

  // 3. Activar Row Level Security (RLS) en las tablas públicas de la app
  for (const table of RLS_TABLES) {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE public."${table}" ENABLE ROW LEVEL SECURITY;`
    );
  }
  console.log(`RLS habilitado en tablas: ${RLS_TABLES.join(", ")}.`);

  // 4. Verificación final consultando storage.buckets y pg_tables
  const buckets = await prisma.$queryRawUnsafe<BucketRow[]>(`
    SELECT id, name, public, file_size_limit, allowed_mime_types
    FROM storage.buckets
    WHERE id = '${BUCKET_ID}';
  `);

  const rlsStatus = await prisma.$queryRawUnsafe<TableRlsRow[]>(`
    SELECT tablename, rowsecurity
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename IN ('Admin', 'Tournament', 'Team', 'Match', 'TeamAvatar')
    ORDER BY tablename;
  `);

  console.log("\n=== Verificación storage.buckets ===");
  console.log(
    JSON.stringify(
      buckets.map((b) => ({
        ...b,
        file_size_limit:
          typeof b.file_size_limit === "bigint"
            ? Number(b.file_size_limit)
            : b.file_size_limit,
      })),
      null,
      2
    )
  );

  console.log("\n=== Verificación RLS en public.* ===");
  console.log(JSON.stringify(rlsStatus, null, 2));

  if (buckets.length === 0) {
    throw new Error(`No se encontró el bucket '${BUCKET_ID}' tras la configuración.`);
  }
}

main()
  .catch((error) => {
    console.error("Error ejecutando prisma/setup-supabase-storage.ts:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
