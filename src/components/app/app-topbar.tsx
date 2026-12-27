import Link from "next/link";
import { RiArrowLeftLine, RiLogoutBoxRLine } from "@remixicon/react";
import { logout } from "@/modules/auth/actions";
import { Button } from "@/components/base/buttons/button";
import { BrandPlate } from "@/components/ui/logo-plate";
import { ThemeControl } from "@/components/ui/theme-control";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase() || "?";
}

/** Topbar for the event list and the account page (the event shell has its own). */
export function AppTopbar({
  displayName,
  back,
  label,
}: {
  displayName: string;
  back?: { href: string; label: string };
  label?: string;
}) {
  return (
    <header className="app-topbar">
      <div className="flex min-w-0 items-center gap-1.5">
        {back ? (
          <Link href={back.href} className="event-back" aria-label={back.label}>
            <RiArrowLeftLine className="size-4" aria-hidden />
            <span className="hidden sm:inline">{back.label}</span>
          </Link>
        ) : null}
        <Link href="/eventos" aria-label="FCCMF e Armageddon — meus eventos" className="inline-flex shrink-0">
          <BrandPlate compact className="sm:hidden" />
          <BrandPlate className="hidden sm:inline-flex" />
        </Link>
        {label ? <span className="topbar-context">{label}</span> : null}
      </div>
      <div className="topbar-user">
        <ThemeControl />
        <span className="avatar-chip" title={displayName}>
          <span className="avatar-initials" aria-hidden>
            {initials(displayName)}
          </span>
          <span className="avatar-chip-name hidden md:inline">{displayName}</span>
        </span>
        <form action={logout}>
          <Button
            type="submit"
            variant="secondary"
            size="medium"
            leadingIcon={RiLogoutBoxRLine}
            className="h-10 rounded-xl px-2.5 sm:px-3"
          >
            Sair
          </Button>
        </form>
      </div>
    </header>
  );
}
