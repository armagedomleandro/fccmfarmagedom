import { eq } from "drizzle-orm";
import Link from "next/link";
import { RiArrowRightLine, RiFileList3Line, RiListOrdered } from "@remixicon/react";
import { database } from "@/db/client";
import { categories } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { PageHeader } from "@/components/ui/page-header";
import { StatusPill } from "@/components/ui/status-pill";

export default async function SheetsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  await requireEvent(eventId, ["admin", "judge", "coordination"]);
  const list = await database().select().from(categories).where(eq(categories.eventId, eventId)).orderBy(categories.division, categories.sortOrder);
  const active = list.filter((category) => category.state !== "archived");
  return (
    <>
      <PageHeader
        eyebrow="Súmulas"
        title="Súmulas por categoria"
        subtitle="O modelo acompanha a súmula enviada: número, nome do atleta, treinador e pontuação. Somente atletas aptos e numerados aparecem."
      />
      {active.length ? (
        <div className="card-grid">
          {active.map((category) => (
            <Link className="event-card" key={category.id} href={`/eventos/${eventId}/sumulas/${category.id}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-caption-1-semibold tracking-[0.08em] text-text-tertiary uppercase">
                  <RiFileList3Line className="size-3.5" aria-hidden />
                  {category.division}
                </span>
                <StatusPill tone={category.state === "closed" ? "is-info" : "is-ok"}>
                  {category.state === "closed" ? "Fechada" : "Em edição"}
                </StatusPill>
              </div>
              <div className="event-card-body">
                <h2 className="event-card-title">{category.name}</h2>
                <p className="event-card-meta">
                  <RiListOrdered className="size-4 shrink-0" aria-hidden />
                  Ordem {category.sortOrder}
                </p>
              </div>
              <div className="event-card-foot">
                <span className="muted">Súmula oficial</span>
                <span className="event-card-cta">
                  Visualizar e imprimir
                  <RiArrowRightLine className="size-4" aria-hidden />
                </span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <RiFileList3Line aria-hidden />
          <strong>Nenhuma categoria disponível para súmula.</strong>
          <span>Cadastre as categorias nas configurações para gerar as súmulas.</span>
        </div>
      )}
    </>
  );
}
