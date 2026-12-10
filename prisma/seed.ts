import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const username = (process.env.SEED_ADMIN_USERNAME || "ADMIN001").trim();
  const password = process.env.SEED_ADMIN_PASSWORD || "admin111";

  const passwordHash = await bcrypt.hash(password, 10);

  const admin = await prisma.admin.upsert({
    where: { username },
    update: {
      passwordHash,
    },
    create: {
      username,
      passwordHash,
    },
  });

  console.log(`Seed completado: Admin listo -> ${admin.username} (id: ${admin.id})`);
}

main()
  .catch((error) => {
    console.error("Error ejecutando prisma/seed.ts:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
