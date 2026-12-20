import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Award, ExternalLink, LogOut, Medal, Pencil, Plus, Trash2, Trophy, Users } from "lucide-react";
import { API_URL, api } from "../api";

type Aluno = { id: string; nomeCompleto: string; turma: string };
type Olimpiada = { id: string; nome: string; sigla: string };
type Conquista = { id: string; alunoId: string; olimpiadaId: string; premiacao: string; ano: number; descricao: string | null; nomeOriginalArquivo: string | null; aluno: Aluno; olimpiada: Olimpiada };
const premiacoes = ["Medalha de ouro", "Medalha de prata", "Medalha de bronze", "Menção honrosa"];
const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Não foi possível concluir a operação.";

export default function Admin() {
  const [tab, setTab] = useState<"alunos" | "olimpiadas" | "conquistas">("alunos");
  const navigate = useNavigate();
  function logout() { localStorage.removeItem("npoc-token"); navigate("/login"); }
  return (
    <main className="admin-layout">
      <aside className="sidebar">
        <Link className="brand" to="/"><span className="brand-mark"><Award size={22} /></span><span><strong>NPOC</strong><small>Painel administrativo</small></span></Link>
        <nav>
          <button className={tab === "alunos" ? "active" : ""} onClick={() => setTab("alunos")}><Users size={18} /> Estudantes</button>
          <button className={tab === "olimpiadas" ? "active" : ""} onClick={() => setTab("olimpiadas")}><Trophy size={18} /> Olimpíadas</button>
          <button className={tab === "conquistas" ? "active" : ""} onClick={() => setTab("conquistas")}><Medal size={18} /> Conquistas</button>
        </nav>
        <button className="logout" onClick={logout}><LogOut size={18} /> Sair</button>
      </aside>
      <section className="admin-content">
        {tab === "alunos" && <Alunos />}
        {tab === "olimpiadas" && <Olimpiadas />}
        {tab === "conquistas" && <Conquistas />}
      </section>
    </main>
  );
}

function Alunos() {
  const [items, setItems] = useState<Aluno[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [turma, setTurma] = useState("");
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);
  async function load() { setItems(await api<Aluno[]>("/api/admin/alunos")); }
  useEffect(() => { load().catch((e) => setErro(errorMessage(e))); }, []);
  function reset() { setEditing(null); setNome(""); setTurma(""); }
  async function submit(e: FormEvent) {
    e.preventDefault(); setErro(""); setBusy(true);
    try {
      await api(editing ? `/api/admin/alunos/${editing}` : "/api/admin/alunos", {
        method: editing ? "PUT" : "POST", body: JSON.stringify({ nomeCompleto: nome, turma }),
      });
      reset(); await load();
    } catch (error) { setErro(errorMessage(error)); } finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (!confirm("Excluir este estudante? Antes, remova as conquistas vinculadas.")) return;
    setErro("");
    try { await api(`/api/admin/alunos/${id}`, { method: "DELETE" }); if (editing === id) reset(); await load(); }
    catch (error) { setErro(errorMessage(error)); }
  }
  return <Panel title="Estudantes" subtitle="Cadastre e gerencie os alunos">
    <form className="quick-form" onSubmit={submit}>
      <label>Nome completo<input value={nome} onChange={(e) => setNome(e.target.value)} minLength={2} maxLength={120} required /></label>
      <label>Turma<input value={turma} onChange={(e) => setTurma(e.target.value)} maxLength={30} required /></label>
      <div className="form-actions"><button className="icon-button" disabled={busy} type="submit">{editing ? "Salvar" : <><Plus size={18} /> Cadastrar</>}</button>{editing && <button className="secondary-button" type="button" onClick={reset}>Cancelar</button>}</div>
    </form>
    {erro && <p className="error" role="alert">{erro}</p>}
    <DataTable headers={["Nome", "Turma", "Ações"]}>
      {items.map((item) => <tr key={item.id}><td>{item.nomeCompleto}</td><td>{item.turma}</td><td><RowActions label={item.nomeCompleto} onEdit={() => { setEditing(item.id); setNome(item.nomeCompleto); setTurma(item.turma); setErro(""); }} onDelete={() => remove(item.id)} /></td></tr>)}
    </DataTable>
  </Panel>;
}

function Olimpiadas() {
  const [items, setItems] = useState<Olimpiada[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [sigla, setSigla] = useState("");
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);
  async function load() { setItems(await api<Olimpiada[]>("/api/admin/olimpiadas")); }
  useEffect(() => { load().catch((e) => setErro(errorMessage(e))); }, []);
  function reset() { setEditing(null); setNome(""); setSigla(""); }
  async function submit(e: FormEvent) {
    e.preventDefault(); setErro(""); setBusy(true);
    try {
      await api(editing ? `/api/admin/olimpiadas/${editing}` : "/api/admin/olimpiadas", {
        method: editing ? "PUT" : "POST", body: JSON.stringify({ nome, sigla }),
      });
      reset(); await load();
    } catch (error) { setErro(errorMessage(error)); } finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (!confirm("Excluir esta olimpíada? Antes, remova as conquistas vinculadas.")) return;
    setErro("");
    try { await api(`/api/admin/olimpiadas/${id}`, { method: "DELETE" }); if (editing === id) reset(); await load(); }
    catch (error) { setErro(errorMessage(error)); }
  }
  return <Panel title="Olimpíadas" subtitle="Cadastre as competições científicas">
    <form className="quick-form" onSubmit={submit}>
      <label>Nome completo<input value={nome} onChange={(e) => setNome(e.target.value)} minLength={2} maxLength={160} required /></label>
      <label>Sigla<input value={sigla} onChange={(e) => setSigla(e.target.value)} maxLength={30} required /></label>
      <div className="form-actions"><button className="icon-button" disabled={busy} type="submit">{editing ? "Salvar" : <><Plus size={18} /> Cadastrar</>}</button>{editing && <button className="secondary-button" type="button" onClick={reset}>Cancelar</button>}</div>
    </form>
    {erro && <p className="error" role="alert">{erro}</p>}
    <DataTable headers={["Nome", "Sigla", "Ações"]}>
      {items.map((item) => <tr key={item.id}><td>{item.nome}</td><td><span className="tag">{item.sigla}</span></td><td><RowActions label={item.nome} onEdit={() => { setEditing(item.id); setNome(item.nome); setSigla(item.sigla); setErro(""); }} onDelete={() => remove(item.id)} /></td></tr>)}
    </DataTable>
  </Panel>;
}

function Conquistas() {
  const [items, setItems] = useState<Conquista[]>([]);
  const [alunos, setAlunos] = useState<Aluno[]>([]);
  const [olimpiadas, setOlimpiadas] = useState<Olimpiada[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [alunoId, setAlunoId] = useState("");
  const [olimpiadaId, setOlimpiadaId] = useState("");
  const [premiacao, setPremiacao] = useState(premiacoes[0]);
  const [ano, setAno] = useState(String(new Date().getFullYear()));
  const [descricao, setDescricao] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [filtroOlimpiada, setFiltroOlimpiada] = useState("");
  const [filtroAno, setFiltroAno] = useState("");
  const [filtroPremiacao, setFiltroPremiacao] = useState("");
  const [erro, setErro] = useState("");
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  async function load() {
    const [records, studentList, olympiadList] = await Promise.all([
      api<Conquista[]>("/api/admin/conquistas"), api<Aluno[]>("/api/admin/alunos"), api<Olimpiada[]>("/api/admin/olimpiadas"),
    ]);
    setItems(records); setAlunos(studentList); setOlimpiadas(olympiadList);
  }
  useEffect(() => { load().catch((e) => setErro(errorMessage(e))); }, []);
  function reset() {
    setEditing(null); setAlunoId(""); setOlimpiadaId(""); setPremiacao(premiacoes[0]);
    setAno(String(new Date().getFullYear())); setDescricao(""); setArquivo(null);
    if (fileInput.current) fileInput.current.value = "";
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    const form = new FormData();
    form.append("alunoId", alunoId); form.append("olimpiadaId", olimpiadaId);
    form.append("premiacao", premiacao); form.append("ano", ano);
    form.append("descricao", descricao);
    if (arquivo) form.append("certificado", arquivo);
    setErro(""); setBusy(true);
    try {
      await api(editing ? `/api/admin/conquistas/${editing}` : "/api/admin/conquistas", { method: editing ? "PUT" : "POST", body: form });
      reset(); await load();
    } catch (error) { setErro(errorMessage(error)); } finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (!confirm("Excluir esta conquista e o certificado, se houver?")) return;
    setErro("");
    try { await api(`/api/admin/conquistas/${id}`, { method: "DELETE" }); if (editing === id) reset(); await load(); }
    catch (error) { setErro(errorMessage(error)); }
  }
  function edit(item: Conquista) {
    setEditing(item.id); setAlunoId(item.alunoId); setOlimpiadaId(item.olimpiadaId);
    setPremiacao(item.premiacao); setAno(String(item.ano)); setDescricao(item.descricao ?? ""); setArquivo(null);
    if (fileInput.current) fileInput.current.value = "";
    setErro("");
  }
  const filtered = items.filter((item) =>
    (!filtroOlimpiada || item.olimpiadaId === filtroOlimpiada) &&
    (!filtroAno || String(item.ano) === filtroAno) &&
    (!filtroPremiacao || item.premiacao === filtroPremiacao));
  const anos = [...new Set(items.map((item) => item.ano))].sort((a, b) => b - a);
  return <Panel title="Conquistas" subtitle="Registre premiações e anexos">
    <form className="achievement-form" onSubmit={submit}>
      <label>Estudante<select value={alunoId} onChange={(e) => setAlunoId(e.target.value)} required><option value="">Selecione</option>{alunos.map((a) => <option key={a.id} value={a.id}>{a.nomeCompleto}</option>)}</select></label>
      <label>Olimpíada<select value={olimpiadaId} onChange={(e) => setOlimpiadaId(e.target.value)} required><option value="">Selecione</option>{olimpiadas.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</select></label>
      <label>Premiação<select value={premiacao} onChange={(e) => setPremiacao(e.target.value)}>{premiacoes.map((p) => <option key={p}>{p}</option>)}</select></label>
      <label>Ano<input type="number" min="1900" max="2100" value={ano} onChange={(e) => setAno(e.target.value)} required /></label>
      <label className="file-field">Certificado PDF (opcional)<input ref={fileInput} type="file" accept="application/pdf,.pdf" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} /></label>
      <label className="description-field">Descrição (opcional, visível ao público)<textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={2000} rows={3} /></label>
      <div className="form-actions"><button className="icon-button" disabled={busy} type="submit">{editing ? "Salvar" : <><Plus size={18} /> Registrar</>}</button>{editing && <button className="secondary-button" type="button" onClick={reset}>Cancelar</button>}</div>
    </form>
    {erro && <p className="error" role="alert">{erro}</p>}
    <div className="filters" aria-label="Filtros de conquistas">
      <label>Olimpíada<select value={filtroOlimpiada} onChange={(e) => setFiltroOlimpiada(e.target.value)}><option value="">Todas</option>{olimpiadas.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</select></label>
      <label>Ano<select value={filtroAno} onChange={(e) => setFiltroAno(e.target.value)}><option value="">Todos</option>{anos.map((year) => <option key={year} value={year}>{year}</option>)}</select></label>
      <label>Premiação<select value={filtroPremiacao} onChange={(e) => setFiltroPremiacao(e.target.value)}><option value="">Todas</option>{premiacoes.map((p) => <option key={p}>{p}</option>)}</select></label>
    </div>
    <DataTable headers={["Estudante", "Olimpíada", "Premiação", "Ano", "Descrição", "Certificado", "Ações"]}>
      {filtered.map((item) => <tr key={item.id}><td>{item.aluno.nomeCompleto}</td><td>{item.olimpiada.sigla}</td><td>{item.premiacao}</td><td>{item.ano}</td><td className="achievement-description">{item.descricao || "—"}</td><td>{item.nomeOriginalArquivo ? <a href={`${API_URL}/api/public/certificados/${item.id}`} target="_blank" rel="noreferrer">Abrir <ExternalLink size={14} /></a> : "Sem certificado"}</td><td><RowActions label={`conquista de ${item.aluno.nomeCompleto}`} onEdit={() => edit(item)} onDelete={() => remove(item.id)} /></td></tr>)}
    </DataTable>
    {filtered.length === 0 && <p className="empty">Nenhuma conquista encontrada.</p>}
  </Panel>;
}

function RowActions({ label, onEdit, onDelete }: { label: string; onEdit: () => void; onDelete: () => void }) {
  return <div className="row-actions"><button type="button" className="edit-button" aria-label={`Editar ${label}`} onClick={onEdit}><Pencil size={16} /></button><button type="button" className="delete-button" aria-label={`Excluir ${label}`} onClick={onDelete}><Trash2 size={16} /></button></div>;
}

function Panel({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return <><header className="admin-header"><div><span>Painel administrativo</span><h1>{title}</h1></div></header><p className="panel-subtitle">{subtitle}</p>{children}</>;
}

function DataTable({ headers, children }: { headers: string[]; children: ReactNode }) {
  return <div className="table-wrap"><table><thead><tr>{headers.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;
}
