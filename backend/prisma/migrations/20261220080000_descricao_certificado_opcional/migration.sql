ALTER TABLE "conquistas"
  ADD COLUMN "descricao" TEXT,
  ALTER COLUMN "arquivoKey" DROP NOT NULL,
  ALTER COLUMN "nomeOriginalArquivo" DROP NOT NULL;

ALTER TABLE "conquistas"
  ADD CONSTRAINT "conquistas_certificado_completo_check"
  CHECK (("arquivoKey" IS NULL) = ("nomeOriginalArquivo" IS NULL));
