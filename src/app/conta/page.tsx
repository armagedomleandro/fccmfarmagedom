import Link from "next/link";
import { requireUser } from "@/lib/access";
import { PasswordForm } from "./password-form";
import { logout } from "@/modules/auth/actions";

export default async function AccountPage() {
  const user = await requireUser({ allowPasswordChange: true });
  return <main className="app-shell">
    <header className="topbar">{user.mustChangePassword ? <span>Primeiro acesso</span> : <Link href="/eventos" className="back-link">Meus eventos</Link>}
      <div className="topbar-user"><span>{user.displayName}</span><form action={logout}><button className="text-button">Sair</button></form></div></header>
    <div className="content"><p className="eyebrow">Minha conta</p><h1>Alterar senha</h1>
      <section className="panel"><p className="muted">{user.mustChangePassword
        ? "Para continuar, troque a senha temporária por uma senha de pelo menos 15 caracteres."
        : "Escolha uma nova senha de pelo menos 15 caracteres."} Após a alteração, todas as sessões serão encerradas. Entre novamente com a nova senha.</p><PasswordForm /></section>
    </div>
  </main>;
}
