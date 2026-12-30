"use client";

import { formatPercent, getChangeTone } from "../lib/format";
import { useI18n } from "../lib/i18n";

const usd = (v) => (v == null ? "—" : `${v < 0 ? "-" : ""}$${Math.abs(v).toFixed(2)}`);

function compactMoney(value, currency, locale) {
  if (value == null) return "—";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1
  }).format(value);
}

function formatDate(text, locale) {
  const date = new Date(`${text}T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? text
    : date.toLocaleDateString(locale, { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function EarningsSection({ earnings, history }) {
  const { t, locale } = useI18n();
  const past = history || [];
  const surprises = past
    .filter((q) => q.actual != null && q.estimate)
    .map((q) => ({ ...q, surprise: ((q.actual - q.estimate) / Math.abs(q.estimate)) * 100 }));
  const beats = surprises.filter((q) => q.surprise > 0).length;

  return (
    <div className="modal-tab-stack">
      {earnings?.nextDate && (
        <div className="fact-row">
          <div>
            <span>{t("Next earnings report")}</span>
            <strong>{formatDate(earnings.nextDate, locale)}</strong>
            {earnings.isEstimate && <small>{t("Estimated date, not confirmed")}</small>}
          </div>
          {surprises.length > 0 && (
            <div>
              <span>{t("Beat estimates")}</span>
              <strong>{t("{n} of last {total} quarters", { n: beats, total: surprises.length })}</strong>
            </div>
          )}
        </div>
      )}

      {earnings?.estimates?.length > 0 && (
        <section className="data-section">
          <h3>{t("Analyst estimates")}</h3>
          <div className="data-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">{t("Period")}</th>
                  <th scope="col">{t("EPS")}</th>
                  <th scope="col">{t("Range")}</th>
                  <th scope="col">{t("Year ago")}</th>
                  <th scope="col">{t("Revenue")}</th>
                  <th scope="col">{t("Growth")}</th>
                  <th scope="col">{t("Raised / cut, 30 days")}</th>
                </tr>
              </thead>
              <tbody>
                {earnings.estimates.map((e) => {
                  const growth = e.revenueGrowth == null ? undefined : e.revenueGrowth * 100;
                  return (
                    <tr key={e.period}>
                      <th scope="row">
                        {t(e.period)}
                        {e.endDate && <small>{t("to {date}", { date: e.endDate.slice(0, 7) })}</small>}
                      </th>
                      <td><strong>{usd(e.eps)}</strong></td>
                      <td>{e.epsLow == null ? "—" : t("{low} to {high}", { low: usd(e.epsLow), high: usd(e.epsHigh) })}</td>
                      <td>{usd(e.epsYearAgo)}</td>
                      <td>{compactMoney(e.revenue, e.revenueCurrency, locale)}</td>
                      <td className={getChangeTone(growth)}>{formatPercent(growth)}</td>
                      <td>{e.up == null && e.down == null ? "—" : `${e.up ?? 0} / ${e.down ?? 0}`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {past.length > 0 && (
        <section className="data-section">
          <h3>{t("Past earnings per share")}</h3>
          <div className="data-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">{t("Quarter")}</th>
                  <th scope="col">{t("Estimate")}</th>
                  <th scope="col">{t("Actual")}</th>
                  <th scope="col">{t("Surprise")}</th>
                </tr>
              </thead>
              <tbody>
                {past.map((q) => {
                  const surprise = surprises.find((s) => s.date === q.date)?.surprise;
                  return (
                    <tr key={q.date}>
                      <th scope="row">{q.date}</th>
                      <td>{usd(q.estimate)}</td>
                      <td><strong>{usd(q.actual)}</strong></td>
                      <td className={getChangeTone(surprise)}>{formatPercent(surprise)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
