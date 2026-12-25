import Link from "next/link";
import { requireUser } from "@/lib/access";
import { PasswordForm } from "./password-form";

export default async function AccountPage() {
  const user = await requireUser();
  return <main className="app-shell">
    <header className="topbar"><Link href="/eventos" className="back-link">Meus eventos</Link><span>{user.displayName}</span></header>
    <div className="content"><p className="eyebrow">Minha conta</p><h1>Alterar senha</h1>
      <section className="panel"><p className="muted">Após a alteração, todas as sessões serão encerradas. Entre novamente com a nova senha.</p><PasswordForm /></section>
    </div>
  </main>;
}
