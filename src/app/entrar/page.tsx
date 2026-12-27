import Image from "next/image";
import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ senha?: string }> }) {
  const { senha } = await searchParams;
  return <main className="login-shell">
    <section className="login-brand" aria-labelledby="headline">
      <div className="login-brand-inner">
        <div className="brand-row" aria-label="FCCMF e Armageddon">
          <div className="login-logo login-logo-fccmf"><Image src="/assets/fccmf.png" alt="FCCMF" width={744} height={296} priority /></div>
          <div className="login-logo login-logo-armageddon"><Image src="/assets/armageddon.png" alt="Armageddon" width={877} height={298} priority /></div>
        </div>
        <p className="eyebrow login-eyebrow">Plataforma de campeonatos</p>
        <h1 id="headline">Cada atleta.<br /><strong>Cada conquista.</strong></h1>
        <p className="login-brand-copy">Inscrições, pesagem e organização dos eventos em um só lugar.</p>
      </div>
    </section>
    <section className="login-panel" aria-labelledby="login-title">
      <div className="login-card">
        <div className="login-card-heading">
          <span className="pill"><span className="pill-mark" aria-hidden="true" />Acesso da equipe</span>
          <h2 id="login-title">Bem-vindo ao campeonato</h2>
          <p>Entre com sua conta para consultar os eventos disponíveis.</p>
        </div>
        {senha === "alterada" && <p className="login-success" role="status">Senha alterada. Entre novamente com a nova senha.</p>}
        <LoginForm />
        <small>Acesso reservado à organização e às equipes autorizadas.</small>
      </div>
    </section>
  </main>;
}
