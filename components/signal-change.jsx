"use client";

import { useEffect, useState } from "react";
import { formatMoney, formatPercent, getChangeTone } from "../lib/format";
import { useI18n } from "../lib/i18n";

const LABELS = { buy: "Buy", hold: "Hold", sell: "Sell" };
const RECENT_DAYS = 30;

const asDate = (day) => new Date(`${day}T12:00:00`);
const formatDay = (day, locale) => asDate(day).toLocaleDateString(locale, { month: "short", day: "numeric" });

/** Saved histories by symbol; pass a symbol for one stock, or nothing for the watchlist. */
export function useSignalHistory(symbol) {
  const [histories, setHistories] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    setHistories({});
    fetch(`/api/signal-history${symbol ? `?symbol=${encodeURIComponent(symbol)}` : ""}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : { histories: {} }))
      .then((payload) => setHistories(payload.histories))
      .catch(() => {}); // an extra: the signals work without it
    return () => controller.abort();
  }, [symbol]);
  return histories;
}

/** Saved changes, oldest first, plus today's when the live signal differs from the last saved one. */
function listChanges(history, label) {
  const changes = history.runs.slice(1).map((run, index) => ({ ...run, before: history.runs[index].label }));
  const last = history.runs.at(-1);
  if (LABELS[label] && last.label !== label) changes.push({ before: last.label, label, from: null, price: null });
  return changes;
}

/** "Hold → Buy, Dec 28" for a change in the last month. */
export function SignalChange({ history, label }) {
  const { t, locale } = useI18n();
  if (!history) return null;
  const change = listChanges(history, label).at(-1);
  if (!change || (change.from && Date.now() - asDate(change.from) > RECENT_DAYS * 86400000)) return null;
  return (
    <small className="signal-change">
      {t(LABELS[change.before])} → {t(LABELS[change.label])}, {change.from ? formatDay(change.from, locale) : t("today")}
    </small>
  );
}

/** The list of changes in the stock window. */
export function SignalHistory({ symbol, label, price }) {
  const { t, locale } = useI18n();
  const history = useSignalHistory(symbol)[symbol];
  if (!history) return null;
  const changes = listChanges(history, label).reverse();
  return (
    <div className="signal-history">
      <h4>{t("Signal history")}</h4>
      {changes.length === 0 ? (
        <p>{t("No change since tracking began on {day}.", { day: formatDay(history.since, locale) })}</p>
      ) : (
        <ul>
          {changes.map((change) => {
            const move = change.price && price ? (price / change.price - 1) * 100 : null;
            return (
              <li key={change.from || "today"}>
                <span>{change.from ? formatDay(change.from, locale) : t("Today")}</span>
                <strong>{t(LABELS[change.before])} → {t(LABELS[change.label])}</strong>
                {move !== null && (
                  <span>
                    {t("at {price}", { price: formatMoney(change.price) })},{" "}
                    <span className={getChangeTone(move)}>{t("{move} since", { move: formatPercent(move) })}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {changes.length > 0 && <p className="factor-note">{t("Tracked since {day}.", { day: formatDay(history.since, locale) })}</p>}
    </div>
  );
}
