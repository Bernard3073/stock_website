export function formatMoney(value) {
  if (typeof value !== "number") return "--";
  const digits = value !== 0 && Math.abs(value) < 1 ? 4 : 2;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: digits
  }).format(value);
}

export function formatNumber(value) {
  if (typeof value !== "number") return "--";
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value);
}

export function formatPercent(value) {
  if (typeof value !== "number") return "--";
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}%`;
}

export function formatCompact(value, locale = "en-US") {
  if (typeof value !== "number") return "--";
  return new Intl.NumberFormat(locale, {
    notation: "compact",
    maximumFractionDigits: 1
  }).format(value);
}

export function getChangeTone(change) {
  if (typeof change !== "number" || change === 0) return "neutral";
  return change > 0 ? "up" : "down";
}

/** "3h ago" for parseable dates; other text (e.g. "Morning briefing") as is. */
export function formatAge(text, now, t, locale) {
  const time = Date.parse(text);
  if (Number.isNaN(time)) return text || "";
  const minutes = Math.max(0, Math.round((now - time) / 60000));
  if (minutes < 60) return t("{n}m ago", { n: Math.max(1, minutes) });
  if (minutes < 60 * 24) return t("{n}h ago", { n: Math.round(minutes / 60) });
  const days = Math.round(minutes / (60 * 24));
  if (days < 7) return t("{n}d ago", { n: days });
  return new Date(time).toLocaleDateString(locale, { month: "short", day: "numeric" });
}
