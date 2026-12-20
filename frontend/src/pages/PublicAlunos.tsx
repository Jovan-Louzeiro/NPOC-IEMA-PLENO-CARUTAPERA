import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search, UserRound } from "lucide-react";
import { api } from "../api";

type Aluno = { id: string; nomeCompleto: string; turma: string };

export default function PublicAlunos() {
  const [alunos, setAlunos] = useState<Aluno[]>([]);
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState("");

  useEffect(() => {
    api<Aluno[]>(`/api/public/alunos${busca ? `?busca=${encodeURIComponent(busca)}` : ""}`)
      .then(setAlunos).catch((e) => setErro(e.message));
  }, [busca]);

  return (
    <main className="page-shell">
      <header className="public-header">
        <Link className="brand dark" to="/"><span className="brand-mark"><UserRound size={22} /></span><span><strong>NPOC</strong><small>Conquistas estudantis</small></span></Link>
      </header>
      <section className="page-content">
        <div className="page-heading"><div><span>Consulta pública</span><h1>Estudantes</h1></div></div>
        <label className="search-box"><Search size={20} /><input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Pesquisar aluno pelo nome..." /></label>
        {erro && <p className="error">{erro}</p>}
        <div className="student-grid">
          {alunos.map((aluno) => (
            <Link className="student-card" key={aluno.id} to={`/alunos/${aluno.id}`}>
              <div className="avatar">{aluno.nomeCompleto.charAt(0)}</div>
              <div><h2>{aluno.nomeCompleto}</h2><p>Turma {aluno.turma}</p></div>
              <span className="arrow">→</span>
            </Link>
          ))}
          {!erro && alunos.length === 0 && <p className="empty">Nenhum estudante encontrado.</p>}
        </div>
      </section>
    </main>
  );
}
