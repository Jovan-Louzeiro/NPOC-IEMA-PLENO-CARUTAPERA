import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import React, { act } from "react";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost:5173" });
Object.defineProperty(globalThis, "window", { configurable: true, value: dom.window });
Object.defineProperty(globalThis, "document", { configurable: true, value: dom.window.document });
Object.defineProperty(globalThis, "navigator", { configurable: true, value: dom.window.navigator });
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: dom.window.localStorage });
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const { createRoot } = await import("react-dom/client");
const { MemoryRouter } = await import("react-router-dom");
const { default: App } = await import("../src/App");
const originalFetch = globalThis.fetch;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root")!);
});

afterEach(async () => {
  await act(async () => root.unmount());
  globalThis.fetch = originalFetch;
});

test("abre o painel após autenticação sem recarregar a página", async () => {
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.endsWith("/api/auth/login")) {
      return Response.json({ token: "token-de-teste" });
    }
    if (url.endsWith("/api/admin/alunos")) return Response.json([]);
    throw new Error("Requisição inesperada");
  };
  await act(async () => root.render(<MemoryRouter initialEntries={["/login"]}><App /></MemoryRouter>));
  const inputs = document.querySelectorAll("input");
  const setValue = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    setValue.call(inputs[0], "coordenador");
    inputs[0].dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    setValue.call(inputs[1], "senha-de-teste");
    inputs[1].dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
  await act(async () => {
    document.querySelector("form")!.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  assert.equal(document.querySelector("h1")?.textContent, "Estudantes");
});

test("redireciona ao login quando não há sessão", async () => {
  await act(async () => root.render(<MemoryRouter initialEntries={["/admin"]}><App /></MemoryRouter>));
  assert.equal(document.querySelector("h1")?.textContent, "Entrar no painel");
});

test("permite registrar descrição sem selecionar PDF", async () => {
  localStorage.setItem("npoc-token", "token-de-teste");
  let submitted: FormData | undefined;
  globalThis.fetch = async (input, options) => {
    const url = String(input);
    if (url.endsWith("/api/admin/conquistas") && options?.method === "POST") {
      submitted = options.body as FormData;
      return Response.json({ id: "award" }, { status: 201 });
    }
    if (url.endsWith("/api/admin/alunos")) return Response.json([{ id: "student", nomeCompleto: "Ana", turma: "1A" }]);
    if (url.endsWith("/api/admin/olimpiadas")) return Response.json([{ id: "olympiad", nome: "Olimpíada", sigla: "O" }]);
    if (url.endsWith("/api/admin/conquistas")) return Response.json([]);
    throw new Error("Requisição inesperada");
  };
  await act(async () => {
    root.render(<MemoryRouter initialEntries={["/admin"]}><App /></MemoryRouter>);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const nav = [...document.querySelectorAll("nav button")].find((button) => button.textContent?.includes("Conquistas"))!;
  await act(async () => { nav.click(); await new Promise((resolve) => setTimeout(resolve, 0)); });

  const form = document.querySelector<HTMLFormElement>(".achievement-form")!;
  const file = form.querySelector<HTMLInputElement>('input[type="file"]')!;
  assert.equal(file.required, false);
  const selects = form.querySelectorAll("select");
  const setSelect = Object.getOwnPropertyDescriptor(dom.window.HTMLSelectElement.prototype, "value")!.set!;
  const textarea = form.querySelector("textarea")!;
  const setText = Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, "value")!.set!;
  await act(async () => {
    setSelect.call(selects[0], "student"); selects[0].dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    setSelect.call(selects[1], "olympiad"); selects[1].dispatchEvent(new dom.window.Event("change", { bubbles: true }));
    setText.call(textarea, "Etapa final"); textarea.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
  await act(async () => {
    form.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  assert.equal(submitted?.get("descricao"), "Etapa final");
  assert.equal(submitted?.has("certificado"), false);
});

test("consulta pública mostra descrição e links apenas quando há certificado", async () => {
  globalThis.fetch = async () => Response.json({
    nomeCompleto: "Ana", turma: "1A", conquistas: [
      { id: "sem", ano: 2025, premiacao: "Menção honrosa", descricao: "Etapa final", temCertificado: false, olimpiada: { id: "o", nome: "Olimpíada", sigla: "O" } },
      { id: "com", ano: 2024, premiacao: "Medalha de ouro", descricao: null, temCertificado: true, olimpiada: { id: "o", nome: "Olimpíada", sigla: "O" } },
    ],
  });
  await act(async () => {
    root.render(<MemoryRouter initialEntries={["/alunos/student"]}><App /></MemoryRouter>);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  assert.ok(document.body.textContent?.includes("Etapa final"));
  assert.ok(document.body.textContent?.includes("Sem certificado"));
  assert.equal(document.querySelectorAll(".certificate-actions a").length, 2);
});
