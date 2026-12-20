import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Download, ExternalLink, Medal } from "lucide-react";
import { API_URL, api } from "../api";

type Conquista = { id: string; premiacao: string; ano: number; descricao: string | null; temCertificado: boolean; olimpiada: { id: string; nome: string; sigla: string } };
type Aluno = { nomeCompleto: string; turma: string; conquistas: Conquista[] };

export default function PublicAluno() {
  const { id } = useParams();
  const [aluno, setAluno] = useState<Aluno | null>(null);
  const [erro, setErro] = useState("");
  useEffect(() => { api<Aluno>(`/api/public/alunos/${id}`).then(setAluno).catch((e) => setErro(e.message)); }, [id]);
  if (erro) return <main className="page-shell"><p className="error-page">{erro}</p></main>;
  if (!aluno) return <main className="page-shell"><p className="loading">Carregando...</p></main>;

  const grupos = new Map<string, Conquista[]>();
  for (const conquista of aluno.conquistas) {
    const grupo = grupos.get(conquista.olimpiada.id) ?? [];
    grupo.push(conquista);
    grupos.set(conquista.olimpiada.id, grupo);
  }

  return (
    <main className="page-shell">
      <header className="public-header"><Link className="back-link" to="/consultar"><ArrowLeft size={18} /> Todos os estudantes</Link></header>
      <section className="student-profile">
        <div className="profile-header">
          <div className="avatar large">{aluno.nomeCompleto.charAt(0)}</div>
          <div><span>Estudante</span><h1>{aluno.nomeCompleto}</h1><p>Turma {aluno.turma}</p></div>
        </div>
        <h2 className="section-title">Conquistas acadêmicas</h2>
        <div className="achievement-list">
          {[...grupos.values()].map((grupo) => <section key={grupo[0].olimpiada.id}>
            <h3>{grupo[0].olimpiada.nome} ({grupo[0].olimpiada.sigla})</h3>
            <div className="achievement-list">
          {grupo.map((conquista) => (
            <article className="achievement" key={conquista.id}>
              <div className="achievement-icon"><Medal size={28} /></div>
              <div className="achievement-main"><span>{conquista.olimpiada.sigla} · {conquista.ano}</span><h3>{conquista.olimpiada.nome}</h3><p>{conquista.premiacao}</p>{conquista.descricao && <p className="achievement-description">{conquista.descricao}</p>}</div>
              <div className="certificate-actions">
                {conquista.temCertificado ? <>
                <a href={`${API_URL}/api/public/certificados/${conquista.id}`} target="_blank" rel="noreferrer"><ExternalLink size={16} /> Visualizar</a>
                <a href={`${API_URL}/api/public/certificados/${conquista.id}?download=1`}><Download size={16} /> Baixar</a>
                </> : <span>Sem certificado</span>}
              </div>
            </article>
          ))}
            </div>
          </section>)}
          {aluno.conquistas.length === 0 && <p className="empty">Este estudante ainda não possui conquistas registradas.</p>}
        </div>
      </section>
    </main>
  );
}
