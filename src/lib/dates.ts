export function formatDate(date: string | null | undefined, timezone = "America/Fortaleza") {
  if (!date) return "Data a confirmar";
  const iso = date.length === 10 ? `${date}T12:00:00Z` : date;
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "long", year: "numeric", timeZone: timezone }).format(new Date(iso));
}

export function withinWindow(now: Date, opens?: Date | null, closes?: Date | null) {
  return Boolean(opens && closes && now >= opens && now <= closes);
}

/** Horários do painel são locais de Fortaleza (UTC-03:00). Rejeita datas normalizadas pelo Date. */
export function parseFortalezaLocalDateTime(input: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input)) throw new Error("Data e hora inválidas.");
  const [year, month, day, hour, minute] = input.match(/\d+/g)!.map(Number);
  const calendar = new Date(Date.UTC(year, month - 1, day, hour, minute));
  if (calendar.getUTCFullYear() !== year || calendar.getUTCMonth() + 1 !== month ||
      calendar.getUTCDate() !== day || calendar.getUTCHours() !== hour ||
      calendar.getUTCMinutes() !== minute) throw new Error("Data e hora inválidas.");
  return new Date(`${input}:00-03:00`);
}
