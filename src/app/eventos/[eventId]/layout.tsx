import Link from "next/link";
import { requireEvent } from "@/lib/access";
import { formatDate } from "@/lib/dates";

export default async function EventLayout({ children, params }: Readonly<{ children: React.ReactNode; params: Promise<{ eventId: string }> }>) {
  const { eventId } = await params;
  const { event, roles } = await requireEvent(eventId);
  const admin = roles.includes("admin");
  const coordinator = roles.includes("coordination");
  const nav = [
    { name: "Contingência", href: "contingencia", show: admin || roles.includes("credentialing") || roles.includes("weighin") },
    { name: "Início", href: "inicio", show: true },
    { name: "Atletas", href: "atletas", show: admin || roles.includes("credentialing") || roles.includes("weighin") },
    { name: "Pesagem", href: "pesagem", show: admin || roles.includes("weighin") },
    { name: "Fotógrafo", href: "fotografo", show: admin || roles.includes("photographer") },
    { name: "Súmulas", href: "sumulas", show: admin || coordinator || roles.includes("judge") },
    { name: "Julgamento", href: "julgamento", show: admin || coordinator || roles.includes("judge") },
    { name: "Configurações", href: "config", show: admin },
  ];
  return <main className="app-shell"><header className="topbar"><Link href="/eventos" className="back-link">← Meus eventos</Link><span className="event-context">{event.name} · {formatDate(event.startsOn, event.timezone)}</span></header>
    <nav className="event-nav" aria-label="Menu do evento">{nav.filter((item) => item.show).map((item) => <Link key={item.href} href={`/eventos/${eventId}/${item.href}`}>{item.name}</Link>)}
      <Link href="/conta">Minha conta</Link></nav>
    <div className="content">{children}</div></main>;
}

