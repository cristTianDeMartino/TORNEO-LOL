import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.SEED_ADMIN_EMAIL || "admin@torneolol.local")
    .trim()
    .toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || "ChangeMe123!";
  const name = (process.env.SEED_ADMIN_NAME || "Admin Principal").trim();

  const passwordHash = await bcrypt.hash(password, 10);

  const admin = await prisma.admin.upsert({
    where: { email },
    update: {
      name,
      passwordHash,
    },
    create: {
      name,
      email,
      passwordHash,
    },
  });

  console.log(`Seed completado: Admin listo -> ${admin.name} <${admin.email}> (id: ${admin.id})`);
}

main()
  .catch((error) => {
    console.error("Error ejecutando prisma/seed.ts:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
