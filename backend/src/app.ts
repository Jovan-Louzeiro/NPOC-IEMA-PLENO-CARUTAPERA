import express from "express";
import cors from "cors";
import multer from "multer";
import bcrypt from "bcryptjs";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { Prisma } from "@prisma/client";
import { PDFDocument } from "pdf-lib";
import { z } from "zod";
import { prisma } from "./prisma.js";
import { requireAuth, signToken } from "./auth.js";
import { certificateStorage } from "./storage.js";
import { config } from "./config.js";

export const app = express();
if (config.production) app.set("trust proxy", 1);
app.use(helmet());
app.use(cors({ origin: config.frontendOrigin || true }));
app.use(express.json({ limit: "1mb" }));

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Muitas tentativas. Tente novamente mais tarde." },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, cb) {
    if (file.mimetype !== "application/pdf") {
      cb(new InvalidPdfError());
      return;
    }
    cb(null, true);
  },
});

const alunoSchema = z.object({
  nomeCompleto: z.string().trim().min(2).max(120),
  turma: z.string().trim().min(1).max(30),
});
const olimpiadaSchema = z.object({
  nome: z.string().trim().min(2).max(160),
  sigla: z.string().trim().min(1).max(30).transform((value) => value.toUpperCase()),
});
const premiacoes = ["Medalha de ouro", "Medalha de prata", "Medalha de bronze", "Menção honrosa"] as const;
const conquistaSchema = z.object({
  alunoId: z.string().min(1),
  olimpiadaId: z.string().min(1),
  premiacao: z.enum(premiacoes),
  ano: z.coerce.number().int().min(1900).max(2100),
  descricao: z.string().trim().max(2000).transform((value) => value || null).optional(),
});

class InvalidPdfError extends Error {
  constructor() { super("Arquivo PDF inválido."); }
}

async function validatePdf(buffer: Buffer) {
  if (!buffer.subarray(0, 5).toString("ascii").startsWith("%PDF-")) throw new InvalidPdfError();
  try {
    await PDFDocument.load(buffer);
  } catch {
    throw new InvalidPdfError();
  }
}

app.post("/api/auth/login", loginLimiter, async (req, res) => {
  const parsed = z.object({ usuario: z.string().min(1), senha: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Dados inválidos." }); return; }
  const user = await prisma.usuario.findUnique({ where: { usuario: parsed.data.usuario } });
  if (!user || !(await bcrypt.compare(parsed.data.senha, user.senhaHash))) {
    res.status(401).json({ error: "Usuário ou senha inválidos." });
    return;
  }
  res.json({ token: signToken({ id: user.id, usuario: user.usuario }), usuario: user.usuario });
});

app.get("/api/public/alunos", async (req, res) => {
  const search = typeof req.query.busca === "string" ? req.query.busca.trim() : "";
  const alunos = await prisma.aluno.findMany({
    where: search ? { nomeCompleto: { contains: search, mode: "insensitive" } } : undefined,
    orderBy: { nomeCompleto: "asc" },
  });
  res.json(alunos);
});

app.get("/api/public/alunos/:id", async (req, res) => {
  const id = String(req.params.id);
  const aluno = await prisma.aluno.findUnique({
    where: { id },
    include: {
      conquistas: {
        include: { olimpiada: true },
        orderBy: [{ ano: "desc" }, { premiacao: "asc" }],
      },
    },
  });
  if (!aluno) { res.status(404).json({ error: "Aluno não encontrado." }); return; }
  res.json({
    ...aluno,
    conquistas: aluno.conquistas.map(({ arquivoKey, ...conquista }) => ({
      ...conquista,
      temCertificado: arquivoKey !== null,
    })),
  });
});

app.get("/api/public/certificados/:id", async (req, res) => {
  const conquista = await prisma.conquista.findUnique({ where: { id: String(req.params.id) } });
  if (!conquista?.arquivoKey || !conquista.nomeOriginalArquivo) { res.status(404).json({ error: "Certificado não encontrado." }); return; }
  try {
    const buffer = await certificateStorage.download(conquista.arquivoKey);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `${req.query.download === "1" ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(conquista.nomeOriginalArquivo)}`);
    res.send(buffer);
  } catch (error) {
    console.error("Erro ao acessar certificado:", error);
    res.status(503).json({ error: "Arquivo indisponível no momento." });
  }
});

app.use("/api/admin", requireAuth);

app.get("/api/admin/alunos", async (_req, res) => {
  res.json(await prisma.aluno.findMany({ orderBy: { nomeCompleto: "asc" } }));
});
app.post("/api/admin/alunos", async (req, res) => {
  const parsed = alunoSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Dados inválidos.", details: parsed.error.flatten() }); return; }
  res.status(201).json(await prisma.aluno.create({ data: parsed.data }));
});
app.put("/api/admin/alunos/:id", async (req, res) => {
  const parsed = alunoSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Dados inválidos." }); return; }
  res.json(await prisma.aluno.update({ where: { id: String(req.params.id) }, data: parsed.data }));
});
app.delete("/api/admin/alunos/:id", async (req, res) => {
  const id = String(req.params.id);
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "alunos" WHERE id = ${id} FOR UPDATE`;
    const aluno = await tx.aluno.findUnique({ where: { id }, include: { _count: { select: { conquistas: true } } } });
    if (!aluno) return "missing";
    if (aluno._count.conquistas) return "linked";
    await tx.aluno.delete({ where: { id } });
    return "deleted";
  });
  if (result === "missing") { res.status(404).json({ error: "Estudante não encontrado." }); return; }
  if (result === "linked") { res.status(409).json({ error: "Exclua as conquistas vinculadas antes de excluir o estudante." }); return; }
  res.status(204).send();
});

app.get("/api/admin/olimpiadas", async (_req, res) => {
  res.json(await prisma.olimpiada.findMany({ orderBy: { nome: "asc" } }));
});
app.post("/api/admin/olimpiadas", async (req, res) => {
  const parsed = olimpiadaSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Dados inválidos." }); return; }
  res.status(201).json(await prisma.olimpiada.create({ data: parsed.data }));
});
app.put("/api/admin/olimpiadas/:id", async (req, res) => {
  const parsed = olimpiadaSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Dados inválidos." }); return; }
  res.json(await prisma.olimpiada.update({ where: { id: String(req.params.id) }, data: parsed.data }));
});
app.delete("/api/admin/olimpiadas/:id", async (req, res) => {
  const id = String(req.params.id);
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "olimpiadas" WHERE id = ${id} FOR UPDATE`;
    const olimpiada = await tx.olimpiada.findUnique({ where: { id }, include: { _count: { select: { conquistas: true } } } });
    if (!olimpiada) return "missing";
    if (olimpiada._count.conquistas) return "linked";
    await tx.olimpiada.delete({ where: { id } });
    return "deleted";
  });
  if (result === "missing") { res.status(404).json({ error: "Olimpíada não encontrada." }); return; }
  if (result === "linked") { res.status(409).json({ error: "Exclua as conquistas vinculadas antes de excluir a olimpíada." }); return; }
  res.status(204).send();
});

app.get("/api/admin/conquistas", async (req, res) => {
  const parsed = z.object({
    ano: z.coerce.number().int().min(1900).max(2100).optional(),
    premiacao: z.enum(premiacoes).optional(),
    olimpiadaId: z.string().min(1).optional(),
  }).safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ error: "Filtros inválidos." }); return; }
  const where = parsed.data;
  res.json(await prisma.conquista.findMany({
    where,
    include: { aluno: true, olimpiada: true },
    orderBy: [{ ano: "desc" }, { aluno: { nomeCompleto: "asc" } }],
  }));
});

app.post("/api/admin/conquistas", upload.single("certificado"), async (req, res) => {
  const parsed = conquistaSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Dados inválidos." }); return; }
  let key: string | null = null;
  if (req.file) {
    await validatePdf(req.file.buffer);
    key = await certificateStorage.upload({
      key: "",
      buffer: req.file.buffer,
      mimeType: req.file.mimetype,
      size: req.file.size,
      originalName: req.file.originalname,
    });
  }
  try {
    const record = await prisma.conquista.create({
      data: { ...parsed.data, arquivoKey: key, nomeOriginalArquivo: req.file?.originalname ?? null },
      include: { aluno: true, olimpiada: true },
    });
    res.status(201).json(record);
  } catch (error) {
    if (key) {
      try { await certificateStorage.remove(key); }
      catch (cleanupError) { console.error("Falha ao remover certificado após erro no cadastro:", key, cleanupError); }
    }
    throw error;
  }
});

app.delete("/api/admin/conquistas/:id", async (req, res) => {
  const id = String(req.params.id);
  let removed: { key: string; buffer: Buffer } | undefined;
  let deleted: boolean;
  try {
    deleted = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "conquistas" WHERE id = ${id} FOR UPDATE`;
      const record = await tx.conquista.findUnique({ where: { id } });
      if (!record) return false;
      if (record.arquivoKey) {
        removed = { key: record.arquivoKey, buffer: await certificateStorage.download(record.arquivoKey) };
        await certificateStorage.remove(record.arquivoKey);
      }
      await tx.conquista.delete({ where: { id } });
      return true;
    }, { timeout: 30000 });
  } catch (error) {
    if (removed) {
      try { await certificateStorage.restore(removed.key, removed.buffer); }
      catch (restoreError) { console.error("Falha ao restaurar certificado após erro na exclusão:", removed.key, restoreError); }
    }
    throw error;
  }
  if (!deleted) { res.status(404).json({ error: "Conquista não encontrada." }); return; }
  res.status(204).send();
});

app.put("/api/admin/conquistas/:id", upload.single("certificado"), async (req, res) => {
  const id = String(req.params.id);
  const parsed = conquistaSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Dados inválidos." }); return; }
  const current = await prisma.conquista.findUnique({ where: { id } });
  if (!current) { res.status(404).json({ error: "Conquista não encontrada." }); return; }
  let arquivoKey = current.arquivoKey;
  let nomeOriginalArquivo = current.nomeOriginalArquivo;
  if (req.file) {
    await validatePdf(req.file.buffer);
    arquivoKey = await certificateStorage.upload({
      key: "", buffer: req.file.buffer, mimeType: req.file.mimetype,
      size: req.file.size, originalName: req.file.originalname,
    });
    nomeOriginalArquivo = req.file.originalname;
  }
  let record;
  try {
    const updated = await prisma.conquista.updateMany({
      where: { id, arquivoKey: current.arquivoKey },
      data: { ...parsed.data, arquivoKey, nomeOriginalArquivo },
    });
    if (!updated.count) {
      if (req.file && arquivoKey) await certificateStorage.remove(arquivoKey);
      res.status(409).json({ error: "O registro foi alterado. Atualize a página e tente novamente." });
      return;
    }
    record = await prisma.conquista.findUniqueOrThrow({ where: { id }, include: { aluno: true, olimpiada: true } });
  } catch (error) {
    if (req.file && arquivoKey) {
      const saved = await prisma.conquista.findUnique({ where: { id }, select: { arquivoKey: true } });
      if (saved?.arquivoKey !== arquivoKey) {
        try { await certificateStorage.remove(arquivoKey); }
        catch (cleanupError) { console.error("Falha ao remover novo certificado após erro:", arquivoKey, cleanupError); }
      }
    }
    throw error;
  }
  if (req.file && current.arquivoKey) {
    try { await certificateStorage.remove(current.arquivoKey); }
    catch (error) {
      console.error("Certificado anterior não removido:", current.arquivoKey, error);
      res.status(500).json({ error: "Conquista atualizada, mas o certificado anterior não pôde ser removido. Contate o administrador." });
      return;
    }
  }
  res.json(record);
});

app.get("/api/health", (_req, res) => res.json({ status: "ok" }));

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof InvalidPdfError) {
    res.status(400).json({ error: error.message });
    return;
  }
  if (error instanceof multer.MulterError) {
    res.status(400).json({ error: error.code === "LIMIT_FILE_SIZE" ? "Arquivo maior que 10 MB." : "Falha no upload." });
    return;
  }
  if (error instanceof SyntaxError && "body" in error) {
    res.status(400).json({ error: "JSON inválido." });
    return;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2025") { res.status(404).json({ error: "Registro não encontrado." }); return; }
    if (error.code === "P2002") { res.status(409).json({ error: "Já existe um registro com esses dados." }); return; }
    if (error.code === "P2003") { res.status(400).json({ error: "Registro relacionado não encontrado." }); return; }
  }
  console.error(error);
  res.status(500).json({ error: "Erro interno do servidor." });
});
