"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ComponentType } from "react";
import {
  RiAccountCircleLine,
  RiAlertLine,
  RiCameraLine,
  RiFileList3Line,
  RiFileTextLine,
  RiGroupLine,
  RiHome5Line,
  RiMedalLine,
  RiMoreLine,
  RiScales3Line,
  RiSettings3Line,
} from "@remixicon/react";
import { Drawer, DrawerBody, DrawerFooter, DrawerHeader } from "@/components/base/drawer/drawer";
import { ThemeControl } from "@/components/ui/theme-control";

export type NavigationItem = { name: string; href: string; visible: boolean };

type IconComponent = ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;

const icons: Record<string, IconComponent> = {
  inicio: RiHome5Line,
  atletas: RiGroupLine,
  pesagem: RiScales3Line,
  sumulas: RiFileList3Line,
  julgamento: RiMedalLine,
  fotografo: RiCameraLine,
  contingencia: RiAlertLine,
  config: RiSettings3Line,
};

export function EventNavigation({ eventId, items }: { eventId: string; items: NavigationItem[] }) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const directItems = items.slice(0, 4);
  const moreItems = items.slice(4);
  const active = (href: string) => pathname === `/eventos/${eventId}/${href}` || pathname.startsWith(`/eventos/${eventId}/${href}/`);
  const accountActive = pathname === "/conta";
  const moreActive = moreItems.some((item) => active(item.href));

  const sidebarLink = (item: NavigationItem) => {
    const Icon = icons[item.href] ?? RiFileTextLine;
    return (
      <Link
        key={item.href}
        href={`/eventos/${eventId}/${item.href}`}
        aria-current={active(item.href) ? "page" : undefined}
        title={item.name}
        className="nav-link"
      >
        <Icon className="nav-link-icon" aria-hidden />
        <span className="nav-link-label">{item.name}</span>
      </Link>
    );
  };

  const mobileLink = (item: NavigationItem) => {
    const Icon = icons[item.href] ?? RiFileTextLine;
    return (
      <Link
        key={item.href}
        href={`/eventos/${eventId}/${item.href}`}
        aria-current={active(item.href) ? "page" : undefined}
        className="mobile-nav-link"
      >
        <Icon aria-hidden />
        <span>{item.name}</span>
      </Link>
    );
  };

  const drawerLink = (item: NavigationItem) => {
    const Icon = icons[item.href] ?? RiFileTextLine;
    return (
      <Link
        key={item.href}
        href={`/eventos/${eventId}/${item.href}`}
        aria-current={active(item.href) ? "page" : undefined}
        className="more-drawer-link"
        onClick={() => setMoreOpen(false)}
      >
        <Icon aria-hidden />
        <span>{item.name}</span>
      </Link>
    );
  };

  return (
    <>
      <nav className="event-sidebar" aria-label="Menu do evento">
        <span className="sidebar-caption">Evento</span>
        <div className="sidebar-nav">{items.map(sidebarLink)}</div>
        <div className="sidebar-foot">
          <Link href="/conta" className="nav-link" aria-current={accountActive ? "page" : undefined} title="Minha conta">
            <RiAccountCircleLine className="nav-link-icon" aria-hidden />
            <span className="nav-link-label">Minha conta</span>
          </Link>
          <div className="sidebar-theme">
            <ThemeControl />
          </div>
        </div>
      </nav>

      <nav className="event-mobile-nav" aria-label="Menu do evento no celular">
        {directItems.map(mobileLink)}
        <button
          type="button"
          className="mobile-more-btn"
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          aria-label="Mais opções do evento"
          data-current={moreActive ? "true" : undefined}
          onClick={() => setMoreOpen(true)}
        >
          <RiMoreLine aria-hidden />
          <span>Mais</span>
        </button>
      </nav>

      <Drawer
        isOpen={moreOpen}
        onOpenChange={setMoreOpen}
        placement="bottom"
        aria-label="Mais opções do evento"
        className="more-drawer"
      >
        <DrawerHeader title="Mais opções" description="Navegação do evento e preferências." closeLabel="Fechar" />
        <DrawerBody>
          <div className="more-drawer-nav">
            {moreItems.map(drawerLink)}
            <Link
              href="/conta"
              className="more-drawer-link"
              aria-current={accountActive ? "page" : undefined}
              onClick={() => setMoreOpen(false)}
            >
              <RiAccountCircleLine aria-hidden />
              <span>Minha conta</span>
            </Link>
          </div>
        </DrawerBody>
        <DrawerFooter className="flex items-center justify-between gap-3">
          <span className="muted">Tema da interface</span>
          <ThemeControl size="medium" />
        </DrawerFooter>
      </Drawer>
    </>
  );
}
