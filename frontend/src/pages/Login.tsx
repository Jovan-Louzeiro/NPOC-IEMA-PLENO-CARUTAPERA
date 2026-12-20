import { FormEvent, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Award, LockKeyhole } from "lucide-react";
import { api } from "../api";

export default function Login() {
  const navigate = useNavigate();
  const [usuario, setUsuario] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setErro("");
    try {
      const response = await api<{ token: string }>("/api/auth/login", { method: "POST", body: JSON.stringify({ usuario, senha }) });
      localStorage.setItem("npoc-token", response.token);
      navigate("/admin");
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Falha no acesso.");
    }
  }
  return (
    <main className="login-page">
      <form className="login-card" onSubmit={submit}>
        <Link className="brand dark" to="/"><span className="brand-mark"><Award size={24} /></span><span><strong>NPOC</strong><small>Área administrativa</small></span></Link>
        <div className="login-icon"><LockKeyhole size={24} /></div>
        <h1>Entrar no painel</h1>
        <label>Usuário<input value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" required /></label>
        <label>Senha<input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password" required /></label>
        {erro && <p className="error">{erro}</p>}
        <button className="primary-button" type="submit">Acessar painel</button>
      </form>
    </main>
  );
}
