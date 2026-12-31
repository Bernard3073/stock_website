"use client";

import { useEffect, useMemo, useState } from "react";
import { formatMoney } from "../lib/format";
import { GradeBadge } from "./factor-grades";
import { useI18n } from "../lib/i18n";
import { SignalChange, useSignalHistory } from "./signal-change";

const PARALLEL = 4; // each symbol costs the server several Yahoo requests
const KEEP_MS = 30 * 60 * 1000; // as long as the server caches an estimate
const ORDER = ["buy", "hold", "sell", "none", "error", "loading"];
const FILTERS = ["buy", "hold", "sell", "none"];
export const SIGNAL_PARTS = [
  ["price", "Value"],
  ["quality", "Quality"],
  ["outlook", "Outlook"],
  ["debt", "Debt"],
  ["news", "News"]
];
export const LABELS = { buy: "Buy", hold: "Hold", sell: "Sell", none: "No signal", error: "Didn’t load" };

// Outlives the component, so switching tabs does not load everything again.
const loaded = new Map();

function readLoaded(symbols) {
  const fresh = symbols.filter((s) => loaded.has(s) && Date.now() - loaded.get(s).at < KEEP_MS);
  return Object.fromEntries(fresh.map((s) => [s, loaded.get(s)]));
}

/** "buy", "hold", "sell" or "none"; "loading" and "error" while there is no answer. */
export function getSignalState(result) {
  if (!result) return "loading";
  return result.failed ? "error" : result.combined?.label || "none";
}

// v=2: browsers may still hold answers from before they included the signal.
async function loadSignal(symbol, signal) {
  const response = await fetch(`/api/peers?symbol=${encodeURIComponent(symbol)}&lang=en&v=2`, { signal });
  if (!response.ok) throw new Error("failed");
  const { fairValue, companies, signal: combined } = await response.json();
  const own = companies.find((company) => company.symbol === symbol);
  return { at: Date.now(), estimate: fairValue, combined: combined || null, name: own?.shortName || null, rating: own?.rating || null };
}

export function useSignals(symbols) {
  const key = symbols.join(",");
  const [results, setResults] = useState(() => readLoaded(symbols));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const known = readLoaded(symbols);
    setResults(known);
    const queue = symbols.filter((symbol) => !known[symbol]);

    async function work() {
      while (queue.length > 0 && !controller.signal.aborted) {
        const symbol = queue.shift();
        let result;
        try {
          result = await loadSignal(symbol, controller.signal);
          loaded.set(symbol, result);
        } catch {
          result = { failed: true };
        }
        if (!controller.signal.aborted) setResults((current) => ({ ...current, [symbol]: result }));
      }
    }
    for (let i = 0; i < PARALLEL; i++) work();
    return () => controller.abort();
  }, [key, attempt]);

  return [results, () => setAttempt((n) => n + 1)];
}

/** Every watchlist stock's combined signal and the grades behind it. */
export function WatchlistSignals({ stocks, onSelect }) {
  const { t } = useI18n();
  const symbols = useMemo(() => stocks.map((stock) => stock.symbol).sort(), [stocks]);
  const [results, retry] = useSignals(symbols);
  const histories = useSignalHistory();
  const [filter, setFilter] = useState(null); // null shows every stock

  const rows = stocks
    .map((stock) => {
      const result = results[stock.symbol];
      return {
        stock,
        estimate: result?.estimate,
        combined: result?.combined,
        signal: getSignalState(result),
        name: result?.name
      };
    })
    .sort(
      (a, b) =>
        ORDER.indexOf(a.signal) - ORDER.indexOf(b.signal) ||
        (b.combined?.score ?? 0) - (a.combined?.score ?? 0) ||
        a.stock.symbol.localeCompare(b.stock.symbol)
    );
  const count = (signal) => rows.filter((row) => row.signal === signal).length;
  const done = rows.length - count("loading");
  // Removing the last stock of a kind from the watchlist would otherwise leave an empty table.
  const activeFilter = filter && count(filter) > 0 ? filter : null;
  const shown = activeFilter ? rows.filter((row) => row.signal === activeFilter) : rows;

  return (
    <div className="signals">
      {done < rows.length ? (
        <p className="signals-summary" role="status">
          {t("Checking {done} of {total} stocks…", { done, total: rows.length })}
        </p>
      ) : (
        <div className="signals-summary" role="group" aria-label={t("Filter by signal")}>
          <button
            type="button"
            className="signal-filter"
            aria-pressed={!activeFilter}
            onClick={() => setFilter(null)}
          >
            {t("All")} <span>{rows.length}</span>
          </button>
          {FILTERS.map((signal) => (
            <button
              key={signal}
              type="button"
              className={`signal-filter ${signal}`}
              aria-pressed={activeFilter === signal}
              disabled={count(signal) === 0}
              onClick={() => setFilter(activeFilter === signal ? null : signal)}
            >
              {t(LABELS[signal])} <span>{count(signal)}</span>
            </button>
          ))}
        </div>
      )}
      {done === rows.length && count("error") > 0 && (
        <p className="factor-note">
          {t("Didn’t load: {n}.", { n: count("error") })}{" "}
          <button type="button" className="signals-retry" onClick={retry}>{t("Try again")}</button>
        </p>
      )}

      <div className="data-scroll">
        <table className="data-table signals-table">
          <thead>
            <tr>
              <th scope="col">{t("Company")}</th>
              <th scope="col">{t("Signal")}</th>
              <th scope="col">{t("Score")}</th>
              {SIGNAL_PARTS.map(([id, label]) => <th key={id} scope="col" className="grade-cell">{t(label)}</th>)}
              <th scope="col">{t("Price")}</th>
              <th scope="col">{t("Buy range")}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ stock, estimate, combined, signal, name }) => {
              const range = estimate?.available;
              const shortName = [name, stock.shortName].find((text) => text && text !== stock.symbol);
              return (
                <tr key={stock.symbol}>
                  <th scope="row">
                    <button
                      type="button"
                      onClick={() => onSelect({ ...stock, shortName: shortName || stock.symbol })}
                      title={t("Open analysis for {symbol}", { symbol: stock.symbol })}
                    >
                      {stock.symbol}
                    </button>
                    {shortName && <small title={shortName}>{shortName}</small>}
                  </th>
                  <td>
                    {signal === "loading" ? "…" : <span className={`signal ${signal}`}>{t(LABELS[signal])}</span>}
                    {signal === "none" && <small>{t(estimate ? "Too little data" : "Funds have no signal")}</small>}
                    <SignalChange history={histories[stock.symbol]} label={combined?.label} />
                    {combined?.tooExpensive && <small>{t("Good, but expensive")}</small>}
                    {combined?.lowConfidence && <small>{t("Low confidence")}</small>}
                  </td>
                  <td>{combined ? combined.score.toFixed(2) : "—"}</td>
                  {SIGNAL_PARTS.map(([id]) => {
                    const part = combined?.parts.find((entry) => entry.id === id);
                    return (
                      <td key={id} className="grade-cell" title={part?.detail ? t(part.detail) : undefined}>
                        {part?.grade ? <GradeBadge grade={part.grade} small /> : "—"}
                      </td>
                    );
                  })}
                  <td>{formatMoney(estimate?.price ?? stock.regularMarketPrice)}</td>
                  <td>
                    {range
                      ? t("{low} to {high}", { low: formatMoney(estimate.low), high: formatMoney(estimate.high) })
                      : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="factor-note">
        {t("The score runs from 1 to 5: Buy from 3.5, Sell below 2.5. It weighs value 35%, outlook 25%, quality 20%, debt 10% and news 10%. A dash means there was nothing to grade. Open a stock to see why. These are untested rules based on rough estimates. They do not know your goals, taxes or how much you own, and are not personal advice.")}
      </p>
    </div>
  );
}
