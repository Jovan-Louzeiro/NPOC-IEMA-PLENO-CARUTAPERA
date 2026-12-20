CREATE TABLE "alunos" (
  "id" TEXT NOT NULL,
  "nomeCompleto" TEXT NOT NULL,
  "turma" TEXT NOT NULL,
  "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "atualizadoEm" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "alunos_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "olimpiadas" (
  "id" TEXT NOT NULL,
  "nome" TEXT NOT NULL,
  "sigla" TEXT NOT NULL,
  "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "atualizadoEm" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "olimpiadas_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "olimpiadas_sigla_key" ON "olimpiadas"("sigla");

CREATE TABLE "conquistas" (
  "id" TEXT NOT NULL,
  "alunoId" TEXT NOT NULL,
  "olimpiadaId" TEXT NOT NULL,
  "premiacao" TEXT NOT NULL,
  "ano" INTEGER NOT NULL,
  "arquivoKey" TEXT NOT NULL,
  "nomeOriginalArquivo" TEXT NOT NULL,
  "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "atualizadoEm" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "conquistas_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "conquistas_alunoId_idx" ON "conquistas"("alunoId");
CREATE INDEX "conquistas_olimpiadaId_idx" ON "conquistas"("olimpiadaId");
CREATE INDEX "conquistas_ano_idx" ON "conquistas"("ano");
CREATE INDEX "conquistas_premiacao_idx" ON "conquistas"("premiacao");

CREATE TABLE "usuarios" (
  "id" TEXT NOT NULL,
  "usuario" TEXT NOT NULL,
  "senhaHash" TEXT NOT NULL,
  "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "atualizadoEm" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "usuarios_usuario_key" ON "usuarios"("usuario");

ALTER TABLE "conquistas" ADD CONSTRAINT "conquistas_alunoId_fkey"
  FOREIGN KEY ("alunoId") REFERENCES "alunos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "conquistas" ADD CONSTRAINT "conquistas_olimpiadaId_fkey"
  FOREIGN KEY ("olimpiadaId") REFERENCES "olimpiadas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
