
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const senhaInicial = process.env.ADMIN_INITIAL_PASSWORD;

  if (!senhaInicial) {
    throw new Error("ADMIN_INITIAL_PASSWORD não foi definida no .env");
  }
  if (senhaInicial.length < 12 || Buffer.byteLength(senhaInicial) > 72) {
    throw new Error("ADMIN_INITIAL_PASSWORD deve ter pelo menos 12 caracteres e no máximo 72 bytes.");
  }

  const senhaHash = await bcrypt.hash(senhaInicial, 12);

  await prisma.usuario.upsert({
    where: { usuario: "coordenador" },
    update: {
      senhaHash,
    },
    create: {
      usuario: "coordenador",
      senhaHash,
    },
  });

  await prisma.olimpiada.upsert({
    where: { sigla: "OBMEP" },
    update: {},
    create: {
      nome: "Olimpíada Brasileira de Matemática das Escolas Públicas",
      sigla: "OBMEP",
    },
  });

  console.log("Seed concluído com sucesso.");
}

main()
  .catch((error) => {
    console.error("Erro ao executar seed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
