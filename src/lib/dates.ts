export function formatDate(date: string | null | undefined, timezone = "America/Fortaleza") {
  if (!date) return "Data a confirmar";
  const iso = date.length === 10 ? `${date}T12:00:00Z` : date;
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "long", year: "numeric", timeZone: timezone }).format(new Date(iso));
}

export function withinWindow(now: Date, opens?: Date | null, closes?: Date | null) {
  return Boolean(opens && closes && now >= opens && now <= closes);
}
