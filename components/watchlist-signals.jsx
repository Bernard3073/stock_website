"use client";

import { useEffect, useMemo, useState } from "react";
import { formatMoney, formatPercent } from "../lib/format";
import { getPriceSignal } from "../lib/fair-value";
import { useI18n } from "../lib/i18n";

const PARALLEL = 4; // each symbol costs the server several Yahoo requests
const KEEP_MS = 30 * 60 * 1000; // as long as the server caches an estimate
const ORDER = ["buy", "hold", "sell", "none", "error", "loading"];
const FILTERS = ["buy", "hold", "sell", "none"];
export const LABELS = { buy: "Buy", hold: "Hold", sell: "Sell", none: "No signal", error: "Didn’t load" };

// Outlives the component, so switching tabs does not load everything again.
const loaded = new Map();

function readLoaded(symbols) {
  const fresh = symbols.filter((s) => loaded.has(s) && Date.now() - loaded.get(s).at < KEEP_MS);
  return Object.fromEntries(fresh.map((s) => [s, loaded.get(s)]));
}

async function loadSignal(symbol, signal) {
  const response = await fetch(`/api/peers?symbol=${encodeURIComponent(symbol)}&lang=en`, { signal });
  if (!response.ok) throw new Error("failed");
  const { fairValue, companies } = await response.json();
  const own = companies.find((company) => company.symbol === symbol);
  return { at: Date.now(), estimate: fairValue, name: own?.shortName || null, rating: own?.rating || null };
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

function whyNoSignal(estimate) {
  if (!estimate) return "Funds have no buy range";
  return estimate.reason === "disagree" ? "Estimates too far apart" : "Too little data";
}

/** Every watchlist stock's price against its estimated buy range. */
export function WatchlistSignals({ stocks, onSelect }) {
  const { t } = useI18n();
  const symbols = useMemo(() => stocks.map((stock) => stock.symbol).sort(), [stocks]);
  const [results, retry] = useSignals(symbols);
  const [filter, setFilter] = useState(null); // null shows every stock

  const rows = stocks
    .map((stock) => {
      const result = results[stock.symbol];
      const estimate = result?.estimate;
      const signal = !result ? "loading" : result.failed ? "error" : getPriceSignal(estimate);
      const gap = estimate?.available ? (estimate.price / estimate.fairValue - 1) * 100 : null;
      return { stock, estimate, signal, gap, rating: result?.rating, name: result?.name };
    })
    .sort(
      (a, b) =>
        ORDER.indexOf(a.signal) - ORDER.indexOf(b.signal) ||
        (a.gap ?? 0) - (b.gap ?? 0) ||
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
              <th scope="col">{t("Price")}</th>
              <th scope="col">{t("Buy range")}</th>
              <th scope="col">{t("Fair value")}</th>
              <th scope="col">{t("Price vs fair value")}</th>
              <th scope="col">{t("Quant rating")}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ stock, estimate, signal, gap, rating, name }) => {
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
                    {signal === "none" && <small>{t(whyNoSignal(estimate))}</small>}
                    {range && estimate.position === "below" && <small>{t("Far below, check why")}</small>}
                    {range && (estimate.wideSpread || estimate.usesSales) && <small>{t("Low confidence")}</small>}
                  </td>
                  <td>{formatMoney(estimate?.price ?? stock.regularMarketPrice)}</td>
                  <td>
                    {range
                      ? t("{low} to {high}", { low: formatMoney(estimate.low), high: formatMoney(estimate.high) })
                      : "—"}
                  </td>
                  <td>{range ? formatMoney(estimate.fairValue) : "—"}</td>
                  <td>{gap === null ? "—" : formatPercent(gap)}</td>
                  <td>{rating ? <>{rating.score.toFixed(2)}<small>{t(rating.label)}</small></> : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="factor-note">
        {t("Buy: the price is in or below the buy range. Sell: it is more than 20% above fair value. Hold: in between. These come from price alone, using rough estimates. They do not know your goals, taxes or how much you own, and are not personal advice. Read the bear case before acting.")}
      </p>
    </div>
  );
}
