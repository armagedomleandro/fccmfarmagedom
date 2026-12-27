import Link from "next/link";
import Image from "next/image";
import { RiAccountCircleLine, RiArrowLeftLine, RiCalendarLine } from "@remixicon/react";
import { requireEvent } from "@/lib/access";
import { formatDate } from "@/lib/dates";
import { EventNavigation, type NavigationItem } from "@/components/app/event-navigation";
import { ThemeControl } from "@/components/ui/theme-control";

export default async function EventLayout({ children, params }: Readonly<{ children: React.ReactNode; params: Promise<{ eventId: string }> }>) {
  const { eventId } = await params;
  const { event, roles } = await requireEvent(eventId);
  const admin = roles.includes("admin");
  const coordinator = roles.includes("coordination");
  const navigation: NavigationItem[] = [
    { name: "Início", href: "inicio", visible: true },
    { name: "Atletas", href: "atletas", visible: admin || roles.includes("credentialing") || roles.includes("weighin") },
    { name: "Pesagem", href: "pesagem", visible: admin || roles.includes("weighin") },
    { name: "Súmulas", href: "sumulas", visible: admin || coordinator || roles.includes("judge") },
    { name: "Julgamento", href: "julgamento", visible: admin || coordinator || roles.includes("judge") },
    { name: "Fotógrafo", href: "fotografo", visible: admin || roles.includes("photographer") },
    { name: "Contingência", href: "contingencia", visible: admin || roles.includes("credentialing") || roles.includes("weighin") },
    { name: "Configurações", href: "config", visible: admin },
  ];
  const logo = event.brand === "armageddon" ? "/assets/armageddon.png" : "/assets/fccmf.png";

  return (
    <main className={`event-shell brand-${event.brand === "armageddon" ? "armageddon" : "fccmf"}`}>
      <header className="event-topbar">
        <Link href="/eventos" className="event-back" aria-label="Voltar para meus eventos">
          <RiArrowLeftLine className="size-[18px] shrink-0" aria-hidden />
          <span className="event-back-label">Meus eventos</span>
        </Link>
        <div className="event-heading">
          <span className="event-logo-plate">
            <Image src={logo} alt="" width={100} height={44} />
          </span>
          <div className="event-heading-copy">
            <strong className="event-heading-name">{event.name}</strong>
            <span className="event-heading-meta">
              <RiCalendarLine className="size-3.5 shrink-0" aria-hidden />
              {formatDate(event.startsOn, event.timezone)}
            </span>
          </div>
        </div>
        <div className="event-topbar-actions">
          <div className="hidden sm:block">
            <ThemeControl />
          </div>
          <Link href="/conta" className="icon-btn event-topbar-account" aria-label="Minha conta" title="Minha conta">
            <RiAccountCircleLine className="size-5" aria-hidden />
          </Link>
        </div>
      </header>
      <div className="event-workspace">
        <EventNavigation eventId={eventId} items={navigation.filter((item) => item.visible)} />
        <div className="event-content">{children}</div>
      </div>
    </main>
  );
}
