"use client";

import { FactorList } from "./factor-grades";
import { useI18n } from "../lib/i18n";

const percent = (v) => (v == null ? "—" : `${(v * 100).toFixed(2)}%`);
const money = (v) => (v == null ? "—" : `$${v.toFixed(v < 1 ? 3 : 2)}`);

export function DividendsSection({ dividends }) {
  const { t } = useI18n();
  const max = Math.max(...dividends.annual.map((y) => y.amount));
  const facts = [
    ["Yield", percent(dividends.yield)],
    ["5-year average yield", percent(dividends.averageYield)],
    ["Annual payout per share", money(dividends.rate)],
    ["Last payment", money(dividends.lastPayment)],
    ["Ex-dividend date", dividends.exDate || "—"],
    ["Payment date", dividends.payDate || "—"]
  ].filter(([, value]) => value !== "—");

  return (
    <div className="modal-tab-stack">
      <div className="fact-row">
        {facts.map(([label, value]) => (
          <div key={label}>
            <span>{t(label)}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>

      <FactorList title="Dividend grades" factors={dividends.factors} />

      <section className="data-section">
        <h3>{t("Dividends per share by year")}</h3>
        <ul className="dividend-bars">
          {dividends.annual.map((y) => (
            <li key={y.year}>
              <span>{y.partial ? t("{year} so far", { year: y.year }) : y.year}</span>
              <span className="dividend-bar-track">
                <span className={y.partial ? "partial" : ""} style={{ width: `${(y.amount / max) * 100}%` }} />
              </span>
              <strong>{money(y.amount)}</strong>
            </li>
          ))}
        </ul>
        <p className="factor-note">{t("Adjusted for stock splits. Includes any special dividends.")}</p>
      </section>
    </div>
  );
}
