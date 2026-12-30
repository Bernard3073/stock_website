"use client";

import { useEffect, useState } from "react";
import { GradeBadge } from "./factor-grades";
import { formatCompact } from "../lib/format";
import { useI18n } from "../lib/i18n";

const GRADES = [
  ["valuation", "Valuation"],
  ["growth", "Growth"],
  ["profitability", "Profit"],
  ["momentum", "Momentum"],
  ["revisions", "Revisions"]
];

/** Peers and the fair value estimate share this one request. */
export function usePeers(symbol, enabled) {
  const { lang } = useI18n();
  const [state, setState] = useState({ status: "loading" });

  useEffect(() => {
    if (!enabled) return undefined;
    const controller = new AbortController();
    setState({ status: "loading" });
    fetch(`/api/peers?symbol=${encodeURIComponent(symbol)}&lang=${lang}&v=2`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("failed"))))
      .then((data) => setState({ status: "done", data }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: "error" });
      });
    return () => controller.abort();
  }, [symbol, enabled, lang]);

  return state;
}

export function PeersSection({ symbol, state, onSelect }) {
  const { t, locale } = useI18n();
  if (state.status === "loading") return <p className="factor-note" role="status">{t("Comparing with peers…")}</p>;
  if (state.status === "error") {
    return <p className="factor-note">{t("Peer data didn’t load. Close this window and try again in a minute.")}</p>;
  }
  const { companies, industry } = state.data;
  if (companies.length === 0) return <p className="factor-note">{t("No US-listed peers found for {symbol}.", { symbol })}</p>;

  return (
    <section className="data-section">
      <h3>{t("{symbol} and its largest US-listed peers", { symbol })}</h3>
      {industry && <p className="factor-note">{t("Industry: {industry}", { industry })}</p>}
      <div className="data-scroll">
        <table className="data-table peers-table">
          <thead>
            <tr>
              <th scope="col">{t("Company")}</th>
              <th scope="col">{t("Quant rating")}</th>
              {GRADES.map(([id, label]) => <th scope="col" key={id}>{t(label)}</th>)}
              <th scope="col">{t("Market cap")}</th>
              <th scope="col">{t("Forward P/E")}</th>
            </tr>
          </thead>
          <tbody>
            {companies.map((company) => (
              <tr key={company.symbol} className={company.symbol === symbol ? "current" : ""}>
                <th scope="row">
                  {company.symbol === symbol ? (
                    company.symbol
                  ) : (
                    <button type="button" onClick={() => onSelect(company)}>{company.symbol}</button>
                  )}
                  <small title={company.shortName}>{company.shortName}</small>
                </th>
                <td>
                  {company.rating ? (
                    <><strong>{company.rating.score.toFixed(2)}</strong><small>{t(company.rating.label)}</small></>
                  ) : "—"}
                </td>
                {GRADES.map(([id]) => (
                  <td key={id}><GradeBadge grade={company.grades[id]} small /></td>
                ))}
                <td>{company.marketCap == null ? "—" : `$${formatCompact(company.marketCap, locale)}`}</td>
                <td>{company.forwardPE > 0 ? t(`${company.forwardPE.toFixed(1)}x`) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
