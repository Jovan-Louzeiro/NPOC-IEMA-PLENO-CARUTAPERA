import { after, afterEach, before, mock, test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";

process.env.JWT_SECRET = "test-secret-not-used-for-real-accounts";
process.env.NODE_ENV = "test";
delete process.env.SUPABASE_URL;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;

const { app } = await import("../dist/src/app.js");
const { prisma } = await import("../dist/src/prisma.js");
const { certificateStorage } = await import("../dist/src/storage.js");
const { signToken } = await import("../dist/src/auth.js");
const token = signToken({ id: "test-user", usuario: "teste" });
let server;
let base;
let restores = [];

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
afterEach(() => {
  for (const restore of restores.reverse()) restore();
  restores = [];
  mock.restoreAll();
});
after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  await prisma.$disconnect();
});

function headers() { return { Authorization: `Bearer ${token}` }; }
function replace(object, name, implementation) {
  const original = object[name];
  object[name] = implementation;
  restores.push(() => { object[name] = original; });
}
function form(file) {
  const data = new FormData();
  data.set("alunoId", "student");
  data.set("olimpiadaId", "olympiad");
  data.set("premiacao", "Medalha de ouro");
  data.set("ano", "2025");
  if (file) data.set("certificado", file, "certificado.pdf");
  return data;
}

test("área administrativa exige autenticação", async () => {
  const response = await fetch(`${base}/api/admin/alunos`);
  assert.equal(response.status, 401);
});

test("atualização de estudante valida dados e usa registro selecionado", async () => {
  let received;
  replace(prisma.aluno, "update", async (args) => { received = args; return { id: args.where.id, ...args.data }; });
  const response = await fetch(`${base}/api/admin/alunos/student`, {
    method: "PUT", headers: { ...headers(), "Content-Type": "application/json" },
    body: JSON.stringify({ nomeCompleto: "Ana Exemplo", turma: "2A" }),
  });
  assert.equal(response.status, 200);
  assert.deepEqual(received, { where: { id: "student" }, data: { nomeCompleto: "Ana Exemplo", turma: "2A" } });
  const invalid = await fetch(`${base}/api/admin/alunos/student`, {
    method: "PUT", headers: { ...headers(), "Content-Type": "application/json" },
    body: JSON.stringify({ nomeCompleto: "", turma: "2A" }),
  });
  assert.equal(invalid.status, 400);
});

test("bloqueia exclusão de estudante com conquistas", async () => {
  let deleted = false;
  replace(prisma, "$transaction", async (callback) => callback({
    $queryRaw: async () => [],
    aluno: {
      findUnique: async () => ({ _count: { conquistas: 1 } }),
      delete: async () => { deleted = true; },
    },
  }));
  const response = await fetch(`${base}/api/admin/alunos/student`, { method: "DELETE", headers: headers() });
  assert.equal(response.status, 409);
  assert.equal(deleted, false);
});

test("mantém o registro quando a exclusão do certificado falha", async () => {
  let deleted = false;
  replace(prisma, "$transaction", async (callback) => callback({
    $queryRaw: async () => [],
    conquista: {
      findUnique: async () => ({ arquivoKey: "test.pdf" }),
      delete: async () => { deleted = true; },
    },
  }));
  mock.method(certificateStorage, "download", async () => Buffer.from("teste"));
  mock.method(certificateStorage, "remove", async () => { throw new Error("storage indisponível"); });
  mock.method(certificateStorage, "restore", async () => {});
  mock.method(console, "error", () => {});
  const response = await fetch(`${base}/api/admin/conquistas/test`, { method: "DELETE", headers: headers() });
  assert.equal(response.status, 500);
  assert.equal(deleted, false);
});

test("tenta restaurar o certificado se a exclusão do registro falhar", async () => {
  let restored;
  replace(prisma, "$transaction", async (callback) => callback({
    $queryRaw: async () => [],
    conquista: {
      findUnique: async () => ({ arquivoKey: "test.pdf" }),
      delete: async () => { throw new Error("falha simulada"); },
    },
  }));
  mock.method(certificateStorage, "download", async () => Buffer.from("teste"));
  mock.method(certificateStorage, "remove", async () => {});
  mock.method(certificateStorage, "restore", async (key, buffer) => { restored = { key, buffer }; });
  mock.method(console, "error", () => {});
  const response = await fetch(`${base}/api/admin/conquistas/test`, { method: "DELETE", headers: headers() });
  assert.equal(response.status, 500);
  assert.equal(restored.key, "test.pdf");
  assert.equal(restored.buffer.toString(), "teste");
});

test("rejeita arquivo que não é PDF sem armazená-lo", async () => {
  let uploaded = false;
  mock.method(certificateStorage, "upload", async () => { uploaded = true; return "test.pdf"; });
  const response = await fetch(`${base}/api/admin/conquistas`, {
    method: "POST", headers: headers(), body: form(new Blob(["não é PDF"], { type: "application/pdf" })),
  });
  assert.equal(response.status, 400);
  assert.equal(uploaded, false);
});

test("cadastra descrição sem exigir certificado", async () => {
  let data;
  replace(prisma.conquista, "create", async (args) => { data = args.data; return { id: "award", ...data }; });
  mock.method(certificateStorage, "upload", async () => { throw new Error("upload inesperado"); });
  const body = form();
  body.set("descricao", "  Participação na etapa final  ");
  const response = await fetch(`${base}/api/admin/conquistas`, { method: "POST", headers: headers(), body });
  assert.equal(response.status, 201);
  assert.equal(data.descricao, "Participação na etapa final");
  assert.equal(data.arquivoKey, null);
  assert.equal(data.nomeOriginalArquivo, null);
});

test("continua permitindo cadastrar certificado PDF", async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage();
  let data;
  replace(prisma.conquista, "create", async (args) => { data = args.data; return { id: "award", ...data }; });
  mock.method(certificateStorage, "upload", async () => "certificado.pdf");
  const body = form(new Blob([await pdf.save()], { type: "application/pdf" }));
  const response = await fetch(`${base}/api/admin/conquistas`, { method: "POST", headers: headers(), body });
  assert.equal(response.status, 201);
  assert.equal(data.arquivoKey, "certificado.pdf");
  assert.equal(data.nomeOriginalArquivo, "certificado.pdf");
});

test("rejeita descrição maior que o limite", async () => {
  const body = form();
  body.set("descricao", "x".repeat(2001));
  const response = await fetch(`${base}/api/admin/conquistas`, { method: "POST", headers: headers(), body });
  assert.equal(response.status, 400);
});

test("informa ausência de certificado na consulta pública", async () => {
  replace(prisma.aluno, "findUnique", async () => ({
    id: "student",
    conquistas: [
      { id: "sem", arquivoKey: null, descricao: "Conquista sem PDF" },
      { id: "com", arquivoKey: "arquivo.pdf", descricao: null },
    ],
  }));
  const response = await fetch(`${base}/api/public/alunos/student`);
  assert.equal(response.status, 200);
  const aluno = await response.json();
  assert.deepEqual(aluno.conquistas.map((item) => item.temCertificado), [false, true]);
  assert.equal(aluno.conquistas[0].descricao, "Conquista sem PDF");
  assert.equal("arquivoKey" in aluno.conquistas[1], false);
});

test("retorna 404 ao consultar certificado inexistente", async () => {
  replace(prisma.conquista, "findUnique", async () => ({ arquivoKey: null, nomeOriginalArquivo: null }));
  mock.method(certificateStorage, "download", async () => { throw new Error("download inesperado"); });
  const response = await fetch(`${base}/api/public/certificados/sem-pdf`);
  assert.equal(response.status, 404);
});

test("exclui conquista sem certificado sem acessar armazenamento", async () => {
  let deleted = false;
  replace(prisma, "$transaction", async (callback) => callback({
    $queryRaw: async () => [],
    conquista: {
      findUnique: async () => ({ arquivoKey: null }),
      delete: async () => { deleted = true; },
    },
  }));
  mock.method(certificateStorage, "download", async () => { throw new Error("download inesperado"); });
  const response = await fetch(`${base}/api/admin/conquistas/sem-pdf`, { method: "DELETE", headers: headers() });
  assert.equal(response.status, 204);
  assert.equal(deleted, true);
});

test("remove upload quando o cadastro falha", async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage();
  let removed;
  mock.method(certificateStorage, "upload", async () => "test-only.pdf");
  mock.method(certificateStorage, "remove", async (key) => { removed = key; });
  replace(prisma.conquista, "create", async () => { throw new Error("erro simulado"); });
  mock.method(console, "error", () => {});
  const response = await fetch(`${base}/api/admin/conquistas`, {
    method: "POST", headers: headers(), body: form(new Blob([await pdf.save()], { type: "application/pdf" })),
  });
  assert.equal(response.status, 500);
  assert.equal(removed, "test-only.pdf");
});

test("valida filtros de conquistas antes de consultar", async () => {
  const response = await fetch(`${base}/api/admin/conquistas?ano=abc`, { headers: headers() });
  assert.equal(response.status, 400);
});

test("aplica filtros válidos na consulta administrativa", async () => {
  let query;
  replace(prisma.conquista, "findMany", async (args) => { query = args; return []; });
  const response = await fetch(`${base}/api/admin/conquistas?ano=2025&olimpiadaId=obi&premiacao=Medalha%20de%20ouro`, { headers: headers() });
  assert.equal(response.status, 200);
  assert.deepEqual(query.where, { ano: 2025, olimpiadaId: "obi", premiacao: "Medalha de ouro" });
});

test("edita conquista sem substituir o certificado existente", async () => {
  let data;
  replace(prisma.conquista, "findUnique", async () => ({ arquivoKey: "original.pdf", nomeOriginalArquivo: "original.pdf" }));
  replace(prisma.conquista, "updateMany", async (args) => { data = args.data; return { count: 1 }; });
  replace(prisma.conquista, "findUniqueOrThrow", async () => ({ id: "award" }));
  const body = new FormData();
  body.set("alunoId", "student"); body.set("olimpiadaId", "olympiad");
  body.set("premiacao", "Medalha de prata"); body.set("ano", "2024");
  body.set("descricao", "Texto alterado");
  const response = await fetch(`${base}/api/admin/conquistas/award`, { method: "PUT", headers: headers(), body });
  assert.equal(response.status, 200);
  assert.equal(data.arquivoKey, "original.pdf");
  assert.equal(data.premiacao, "Medalha de prata");
  assert.equal(data.descricao, "Texto alterado");
});

test("permite anexar PDF posteriormente a uma conquista sem certificado", async () => {
  const pdf = await PDFDocument.create();
  pdf.addPage();
  let data;
  replace(prisma.conquista, "findUnique", async () => ({ arquivoKey: null, nomeOriginalArquivo: null }));
  replace(prisma.conquista, "updateMany", async (args) => { data = args.data; return { count: 1 }; });
  replace(prisma.conquista, "findUniqueOrThrow", async () => ({ id: "award" }));
  mock.method(certificateStorage, "upload", async () => "novo.pdf");
  mock.method(certificateStorage, "remove", async () => { throw new Error("remoção inesperada"); });
  const body = form(new Blob([await pdf.save()], { type: "application/pdf" }));
  body.set("descricao", "Descrição atualizada");
  const response = await fetch(`${base}/api/admin/conquistas/award`, { method: "PUT", headers: headers(), body });
  assert.equal(response.status, 200);
  assert.equal(data.arquivoKey, "novo.pdf");
  assert.equal(data.nomeOriginalArquivo, "certificado.pdf");
  assert.equal(data.descricao, "Descrição atualizada");
});
