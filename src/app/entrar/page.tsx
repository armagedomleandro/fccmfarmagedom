import Image from "next/image";
import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ senha?: string }> }) {
  const { senha } = await searchParams;
  return <main className="login-shell">
    <section className="login-brand" aria-labelledby="headline">
      <div className="brand-row">
        <Image src="/assets/fccmf.png" alt="FCCMF" width={744} height={296} priority />
        <Image src="/assets/armageddon.png" alt="Armageddon" width={877} height={298} priority />
      </div>
      <p className="eyebrow login-eyebrow">Plataforma de campeonatos</p>
      <h1 id="headline">Cada atleta.<br /><strong>Cada conquista.</strong></h1>
      <p>Inscrições, pesagem e organização dos eventos em um só lugar.</p>
    </section>
    <section className="login-panel" aria-labelledby="login-title">
      <div className="login-card">
        <span className="pill"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 11a4 4 0 1 0-2.2-7.3A5.5 5.5 0 0 1 16 11ZM8.5 11a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm0 2C3.8 13 1 15.7 1 20v1h15v-1c0-4.3-2.8-7-7.5-7Zm8.4 0h-1.3c1.5 1.7 2.4 4 2.4 7v1h5v-1c0-4.3-2.3-7-6.1-7Z" /></svg>Acesso da equipe</span>
        <h2 id="login-title">Bem-vindo ao campeonato</h2>
        <p>Entre com sua conta para consultar os eventos disponíveis.</p>
        {senha === "alterada" && <p role="status">Senha alterada. Entre novamente com a nova senha.</p>}
        <LoginForm />
        <small>Acesso reservado à organização e às equipes autorizadas.</small>
      </div>
    </section>
  </main>;
}
