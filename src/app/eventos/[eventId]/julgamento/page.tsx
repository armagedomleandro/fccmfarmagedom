import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { RiArrowRightLine, RiMedalLine } from "@remixicon/react";
import { database } from "@/db/client";
import { categories } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { PageHeader } from "@/components/ui/page-header";
import { StatusPill } from "@/components/ui/status-pill";

export default async function JudgingPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  await requireEvent(eventId, ["admin", "coordination", "judge"]);
  const list = await database().select().from(categories).where(and(eq(categories.eventId, eventId), eq(categories.state, "open")))
    .orderBy(categories.division, categories.sortOrder);
  return (
    <>
      <PageHeader
        eyebrow="Julgamento"
        title="Pontuação dos juízes"
        subtitle="Cada juiz salva seu rascunho e envia a própria pontuação. As notas enviadas aparecem com o nome do juiz. O cálculo do resultado depende do regulamento oficial."
      />
      {list.length ? (
        <div className="card-grid">
          {list.map((category) => (
            <Link className="event-card" key={category.id} href={`/eventos/${eventId}/julgamento/${category.id}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-caption-1-semibold tracking-[0.08em] text-text-tertiary uppercase">
                  <RiMedalLine className="size-3.5" aria-hidden />
                  {category.division}
                </span>
                <StatusPill tone="is-ok">Aberta</StatusPill>
              </div>
              <div className="event-card-body">
                <h2 className="event-card-title">{category.name}</h2>
                <p className="event-card-meta">Ordem de apresentação {category.sortOrder}</p>
              </div>
              <div className="event-card-foot">
                <span className="muted">Notas dos juízes</span>
                <span className="event-card-cta">
                  Abrir pontuação
                  <RiArrowRightLine className="size-4" aria-hidden />
                </span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <RiMedalLine aria-hidden />
          <strong>Nenhuma categoria aberta para julgamento.</strong>
          <span>Categorias fechadas ou arquivadas não aceitam novas notas.</span>
        </div>
      )}
    </>
  );
}
