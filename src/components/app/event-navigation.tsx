"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export type NavigationItem = { name: string; href: string; visible: boolean };

export function EventNavigation({ eventId, items }: { eventId: string; items: NavigationItem[] }) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const directItems = items.slice(0, 4);
  const moreItems = items.slice(4);
  const active = (href: string) => pathname === `/eventos/${eventId}/${href}` || pathname.startsWith(`/eventos/${eventId}/${href}/`);
  const link = (item: NavigationItem, mobile = false) => <Link key={item.href}
    href={`/eventos/${eventId}/${item.href}`} aria-current={active(item.href) ? "page" : undefined}
    title={item.name} onClick={mobile ? () => setMoreOpen(false) : undefined}>{item.name}</Link>;

  return <>
    <nav className="event-sidebar" aria-label="Menu do evento">
      <span className="nav-caption">Evento</span>
      {items.map((item) => link(item))}
      <Link href="/conta" className="sidebar-account">Minha conta</Link>
    </nav>
    <nav className="event-mobile-nav" aria-label="Menu do evento no celular">
      {directItems.map((item) => link(item, true))}
      {moreItems.length > 0 && <button type="button" aria-expanded={moreOpen} aria-controls="event-more-menu"
        aria-label="Mais opções do evento" onClick={() => setMoreOpen((open) => !open)}>Mais</button>}
      {moreOpen && moreItems.length > 0 && <div id="event-more-menu" className="event-more-menu">
        {moreItems.map((item) => link(item, true))}
        <Link href="/conta" onClick={() => setMoreOpen(false)}>Minha conta</Link>
      </div>}
    </nav>
  </>;
}
