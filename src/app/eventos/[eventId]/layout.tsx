import Link from "next/link";
import Image from "next/image";
import { requireEvent } from "@/lib/access";
import { formatDate } from "@/lib/dates";
import { EventNavigation, type NavigationItem } from "@/components/app/event-navigation";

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

  return <main className={`app-shell event-shell brand-${event.brand === "armageddon" ? "armageddon" : "fccmf"}`}>
    <header className="topbar event-topbar">
      <Link href="/eventos" className="back-link" aria-label="Voltar para meus eventos">← <span className="topbar-back-label">Meus eventos</span></Link>
      <div className="event-heading"><Image src={logo} alt="" width={100} height={44} className="event-logo" />
        <div><strong>{event.name}</strong><span>{formatDate(event.startsOn, event.timezone)}</span></div></div>
      <Link href="/conta" className="event-account">Minha conta</Link>
    </header>
    <div className="event-workspace">
      <EventNavigation eventId={eventId} items={navigation.filter((item) => item.visible)} />
      <div className="content event-content">{children}</div>
    </div>
  </main>;
}
