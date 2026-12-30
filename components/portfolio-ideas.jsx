"use client";

import { useEffect, useMemo, useState } from "react";
import { formatAge, formatMoney } from "../lib/format";
import { getPriceSignal } from "../lib/fair-value";
import { useI18n } from "../lib/i18n";
import { LABELS, useSignals } from "./watchlist-signals";

function Points({ title, points, onSelect }) {
  const { t } = useI18n();
  return (
    <section>
      <h3>{t(title)}</h3>
      <ul className="ideas-points">
        {points.map((point) => (
          <li key={point.title}>
            <strong>{point.title}</strong>
            <p>{point.detail}</p>
            {point.symbols.length > 0 && (
              <p className="ideas-symbols">
                {point.symbols.map((symbol) => (
                  <button key={symbol} type="button" onClick={() => onSelect({ symbol, shortName: symbol })}>
                    {symbol}
                  </button>
                ))}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function IdeaList({ ideas, watchlist, onSelect, onToggle }) {
  const { t } = useI18n();
  const symbols = useMemo(() => ideas.map((idea) => idea.symbol), [ideas]);
  const [results] = useSignals(symbols);
  return (
    <ul className="ideas-list">
      {ideas.map((idea) => {
        const result = results[idea.symbol];
        const estimate = result?.estimate;
        const signal = !result ? "loading" : result.failed ? "error" : getPriceSignal(estimate);
        const added = Boolean(watchlist[idea.symbol]);
        return (
          <li key={idea.symbol}>
            <div className="idea-heading">
              <button
                type="button"
                className="idea-symbol"
                onClick={() => onSelect({ symbol: idea.symbol, shortName: idea.name })}
                title={t("Open analysis for {symbol}", { symbol: idea.symbol })}
              >
                {idea.symbol}
              </button>
              <span className="idea-name">{idea.name}</span>
              {idea.sector && <span className="idea-sector">{t(idea.sector)}</span>}
            </div>
            <p>{idea.reason}</p>
            <p className="idea-risk"><strong>{t("Risk")}</strong> {idea.risk}</p>
            <div className="idea-facts">
              {signal === "loading" ? (
                <span>{t("Checking the price…")}</span>
              ) : (
                <>
                  <span className={`signal ${signal}`}>{t(LABELS[signal])}</span>
                  {estimate?.price && <span>{t("Price")} {formatMoney(estimate.price)}</span>}
                  {estimate?.available && (
                    <span>
                      {t("Buy range")}{" "}
                      {t("{low} to {high}", { low: formatMoney(estimate.low), high: formatMoney(estimate.high) })}
                    </span>
                  )}
                  {result.rating && (
                    <span>{t("Quant rating")} {result.rating.score.toFixed(2)} {t(result.rating.label)}</span>
                  )}
                </>
              )}
              <button type="button" className="idea-add" disabled={added} onClick={() => onToggle(idea.symbol)}>
                {t(added ? "In watchlist" : "Add to watchlist")}
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Claude's analysis of the watchlist and stocks that could join it. */
export function PortfolioIdeas({ watchlist, onSelect, onToggle }) {
  const { t, lang, locale } = useI18n();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [isRunning, setIsRunning] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError("");
    fetch(`/api/portfolio-ideas?lang=${lang}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("failed");
        setData(await response.json());
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("Your saved analysis did not load. Reload the page to try again.");
      });
    return () => controller.abort();
  }, [lang]);

  async function run() {
    setIsRunning(true);
    setError("");
    try {
      const response = await fetch(`/api/portfolio-ideas?lang=${lang}`, { method: "POST" });
      const payload = await response.json();
      if (response.ok) setData(payload);
      else setError(payload.message);
    } catch {
      setError("The AI analysis did not work this time. Try again in a moment.");
    } finally {
      setIsRunning(false);
    }
  }

  const report = data?.report;
  const largest = report?.sectors[0]?.symbols.length || 1;

  return (
    <div className="ideas">
      {!data && !error && <p className="factor-note" role="status">{t("Loading…")}</p>}

      {data && !data.enabled && !report && (
        <p className="factor-note">{t("AI ideas are not set up on this site yet.")}</p>
      )}

      {data?.enabled && (
        <div className="ideas-start">
          <p>
            {report
              ? t("Analysis from {time}.", { time: formatAge(data.createdAt, Date.now(), t, locale) })
              : t("Claude can look at your watchlist as a group and suggest other stocks to research.")}{" "}
            {report && data.outdated && t("Your watchlist has changed since then.")}
          </p>
          <button type="button" className="ideas-run" onClick={run} disabled={isRunning}>
            {t(isRunning ? "Analyzing…" : report ? "Analyze again" : "Analyze my watchlist")}
          </button>
        </div>
      )}
      {isRunning && (
        <p className="factor-note" role="status">{t("This usually takes a minute or two. Keep this page open.")}</p>
      )}
      {error && <p className="ideas-error" role="alert">{t(error)}</p>}

      {report && (
        <>
          <p className="ideas-summary">{report.summary}</p>

          <section>
            <h3>{t("Sectors")}</h3>
            <ul className="ideas-sectors">
              {report.sectors.map((sector) => (
                <li key={sector.name} title={sector.symbols.join(", ")}>
                  <span>{t(sector.name)}</span>
                  <span className="ideas-bar" aria-hidden="true">
                    <span style={{ width: `${(sector.symbols.length / largest) * 100}%` }} />
                  </span>
                  <span>{sector.symbols.length}</span>
                </li>
              ))}
            </ul>
            <p className="factor-note">
              {t("Number of stocks, not money: the site does not know how much of each you own.")}
              {report.covered < report.total &&
                ` ${t("{covered} of {total} symbols had data.", { covered: report.covered, total: report.total })}`}
            </p>
          </section>

          <div className="ideas-columns">
            <Points title="Strengths" points={report.strengths} onSelect={onSelect} />
            <Points title="Risks" points={report.risks} onSelect={onSelect} />
          </div>

          <section>
            <h3>{t("Stocks to research")}</h3>
            {report.ideas.length > 0 ? (
              <IdeaList ideas={report.ideas} watchlist={watchlist} onSelect={onSelect} onToggle={onToggle} />
            ) : (
              <p className="factor-note">{t("No suggestion passed the ticker check this time.")}</p>
            )}
          </section>
        </>
      )}

      <p className="factor-note">
        {t("Written by Claude, an AI, which can be wrong or out of date. Prices and signals come from this site. These are ideas to research, not personal advice. Only your watchlist symbols and public market data are sent, never your name, email or notes.")}
      </p>
    </div>
  );
}
