import { Link, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { Award, LogIn, Medal, ShieldCheck } from "lucide-react";
import PublicAlunos from "./pages/PublicAlunos";
import PublicAluno from "./pages/PublicAluno";
import Admin from "./pages/Admin";
import Login from "./pages/Login";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/consultar" element={<PublicAlunos />} />
      <Route path="/alunos/:id" element={<PublicAluno />} />
      <Route path="/login" element={<Login />} />
      <Route path="/admin/*" element={<ProtectedAdmin />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function ProtectedAdmin() {
  return localStorage.getItem("npoc-token") ? <Admin /> : <Navigate to="/login" replace />;
}

function Home() {
  const navigate = useNavigate();
  return (
    <main className="home">
      <nav className="topbar">
        <Link className="brand" to="/">
          <span className="brand-mark"><Award size={24} /></span>
          <span><strong>NPOC</strong><small>Núcleo de Olimpíadas</small></span>
        </Link>
        <Link className="admin-link" to="/login"><ShieldCheck size={17} /> Área administrativa</Link>
      </nav>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><Medal size={16} /> Excelência acadêmica</div>
          <h1>Celebramos talentos que transformam o futuro.</h1>
          <p>Conheça as conquistas dos estudantes e acesse os certificados das olimpíadas científicas da nossa escola.</p>
          <button className="primary-button" onClick={() => navigate("/consultar")}>
            Consultar certificados <span>→</span>
          </button>
        </div>
        <div className="hero-card" aria-label="Olimpíadas científicas">
          <div className="rings"><span /><span /><span /></div>
          <div className="medal-large"><Medal size={64} /></div>
          <strong>Histórico de conquistas</strong>
          <small>Conhecimento, dedicação e excelência</small>
        </div>
      </section>
      <section className="highlights">
        <article><strong>Organização</strong><span>Histórico completo por estudante</span></article>
        <article><strong>Autenticidade</strong><span>Certificados em PDF seguros</span></article>
        <article><strong>Acesso público</strong><span>Consulta simples e rápida</span></article>
      </section>
    </main>
  );
}
