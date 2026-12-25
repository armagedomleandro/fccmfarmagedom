import { and, eq } from "drizzle-orm";
import Link from "next/link";
import { database } from "@/db/client";
import { categories } from "@/db/schema";
import { requireEvent } from "@/lib/access";

export default async function JudgingPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  await requireEvent(eventId, ["admin", "coordination", "judge"]);
  const list = await database().select().from(categories).where(and(eq(categories.eventId, eventId), eq(categories.state, "open")))
    .orderBy(categories.division, categories.sortOrder);
  return <><p className="eyebrow">Julgamento</p><h1>Pontuação dos juízes</h1>
    <p className="muted">Cada juiz salva seu rascunho e envia a própria pontuação. As notas enviadas aparecem com o nome do juiz. O cálculo do resultado depende do regulamento oficial.</p>
    <div className="event-grid">{list.map((category) => <Link className="event-card" key={category.id} href={`/eventos/${eventId}/julgamento/${category.id}`}>
      <span className="event-status">{category.division}</span><h2>{category.name}</h2><span className="event-link">Abrir pontuação →</span></Link>)}</div>
    {!list.length && <div className="empty-state">Nenhuma categoria aberta para julgamento.</div>}</>;
}
