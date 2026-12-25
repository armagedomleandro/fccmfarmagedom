import { eq } from "drizzle-orm";
import Link from "next/link";
import { database } from "@/db/client";
import { categories } from "@/db/schema";
import { requireEvent } from "@/lib/access";

export default async function SheetsPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  await requireEvent(eventId, ["admin", "judge", "coordination"]);
  const list = await database().select().from(categories).where(eq(categories.eventId, eventId)).orderBy(categories.division, categories.sortOrder);
  return <><p className="eyebrow">Súmulas</p><h1>Súmulas por categoria</h1><p className="muted">O modelo acompanha a súmula enviada: número, nome do atleta, treinador e pontuação. Somente atletas aptos e numerados aparecem.</p>
    <div className="event-grid">{list.filter((c) => c.state !== "archived").map((c) => <Link className="event-card" key={c.id} href={`/eventos/${eventId}/sumulas/${c.id}`}>
      <span className="event-status">{c.division} · {c.state === "closed" ? "Fechada" : "Em edição"}</span><h2>{c.name}</h2><span className="event-link">Visualizar e imprimir →</span></Link>)}</div>
    {!list.length && <div className="empty-state">Cadastre as categorias nas configurações para gerar as súmulas.</div>}</>;
}
