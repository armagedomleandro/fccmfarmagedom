// PostgreSQL jsonb pode reordenar chaves. A forma canônica preserva o hash da súmula após a leitura.
export function canonicalJson(value: unknown): string {
  const serialized = JSON.stringify(value, (_key, item: unknown) => {
    if (item && typeof item === "object" && !Array.isArray(item)) {
      return Object.fromEntries(Object.entries(item).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
    }
    return item;
  });
  if (serialized === undefined) throw new Error("Não é possível gerar o hash de um valor vazio.");
  return serialized;
}
