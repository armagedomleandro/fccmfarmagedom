import { RiShieldKeyholeLine } from "@remixicon/react";
import { requireUser } from "@/lib/access";
import { AppTopbar } from "@/components/app/app-topbar";
import { PageHeader } from "@/components/ui/page-header";
import { PasswordForm } from "./password-form";

export default async function AccountPage() {
  const user = await requireUser({ allowPasswordChange: true });
  return (
    <main className="min-h-dvh bg-background-full">
      <AppTopbar
        displayName={user.displayName}
        label={user.mustChangePassword ? "Primeiro acesso" : undefined}
        back={user.mustChangePassword ? undefined : { href: "/eventos", label: "Meus eventos" }}
      />
      <div className="app-page">
        <PageHeader
          eyebrow="Minha conta"
          title="Alterar senha"
          subtitle={user.mustChangePassword
            ? "Para continuar, troque a senha temporária por uma senha de pelo menos 6 caracteres."
            : "Escolha uma nova senha de pelo menos 6 caracteres."}
        />
        <section className="panel max-w-xl">
          <div className="panel-head">
            <h2 className="panel-title">
              <RiShieldKeyholeLine className="size-5 text-text-secondary" aria-hidden />
              Nova senha
            </h2>
            <span className="status-pill">
              <span className="status-dot" aria-hidden />
              {user.displayName}
            </span>
          </div>
          <p className="panel-desc">
            Após a alteração, todas as sessões serão encerradas. Entre novamente com a nova senha.
          </p>
          <PasswordForm />
        </section>
      </div>
    </main>
  );
}
