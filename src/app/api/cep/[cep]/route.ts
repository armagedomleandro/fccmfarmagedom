import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/access";

const viaCep = z.object({ erro: z.boolean().optional(), logradouro: z.string().optional(),
  bairro: z.string().optional(), localidade: z.string().optional(), uf: z.string().optional() });
const brasilApi = z.object({ street: z.string().optional(), neighborhood: z.string().optional(),
  city: z.string().optional(), state: z.string().optional() });
const requests = new Map<string, { count: number; expires: number }>();

export async function GET(_request: Request, { params }: { params: Promise<{ cep: string }> }) {
  const user = await requireUser();
  const { cep } = await params;
  if (!/^\d{8}$/.test(cep)) return NextResponse.json({ error: "Informe oito dígitos." }, { status: 400 });
  const now = Date.now();
  if (requests.size > 2000) for (const [id, row] of requests) if (row.expires < now) requests.delete(id);
  const bucket = requests.get(user.id);
  if (bucket && bucket.expires > now && bucket.count >= 20) {
    return NextResponse.json({ error: "Muitas consultas. Tente novamente em um minuto." }, { status: 429 });
  }
  requests.set(user.id, bucket && bucket.expires > now ? { ...bucket, count: bucket.count + 1 } :
    { count: 1, expires: now + 60_000 });
  const deadline = AbortSignal.timeout(4000);
  try {
    const first = await fetch(`https://viacep.com.br/ws/${cep}/json/`, {
      signal: AbortSignal.any([deadline, AbortSignal.timeout(1800)]), cache: "no-store",
    });
    if (first.ok) {
      const result = viaCep.safeParse(await first.json());
      if (result.success && !result.data.erro) {
        return NextResponse.json({ street: result.data.logradouro ?? "", neighborhood: result.data.bairro ?? "",
          city: result.data.localidade ?? "", state: result.data.uf ?? "" }, { headers: { "Cache-Control": "private, no-store" } });
      }
    }
  } catch { /* Tentar o segundo provedor dentro do mesmo prazo. */ }
  try {
    const second = await fetch(`https://brasilapi.com.br/api/cep/v2/${cep}`, { signal: deadline, cache: "no-store" });
    if (second.ok) {
      const result = brasilApi.safeParse(await second.json());
      if (result.success && result.data.city && result.data.state) {
        return NextResponse.json({ street: result.data.street ?? "", neighborhood: result.data.neighborhood ?? "",
          city: result.data.city, state: result.data.state }, { headers: { "Cache-Control": "private, no-store" } });
      }
    }
  } catch { /* A digitação manual continua disponível. */ }
  return NextResponse.json({ error: "CEP não encontrado. Preencha o endereço manualmente." },
    { status: 404, headers: { "Cache-Control": "private, no-store" } });
}
