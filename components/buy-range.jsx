"use client";

import { formatMoney } from "../lib/format";
import { useI18n } from "../lib/i18n";

const VERDICTS = {
  below: "The price is below this range. Check the bear case for why before treating it as a bargain.",
  inside: "The price is inside this range.",
  near: "The price is above this range but still under the fair value estimate.",
  above: "The price is above the fair value estimate."
};

function MethodList({ methods }) {
  const { t } = useI18n();
  return (
    <dl>
      {methods.map((method) => (
        <div key={method.label}>
          <dt>{t(method.label)}<small>{t(method.detail)}</small></dt>
          <dd>{formatMoney(method.value)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** `state` is the /api/peers request: { status, data }. */
export function BuyRange({ state }) {
  const { t } = useI18n();
  if (state.status === "error") return null;
  if (state.status === "loading") {
    return (
      <section className="buy-range loading" role="status">
        <h3>{t("Reasonable buy range")}</h3>
        <p className="factor-note">{t("Estimating from peers, past valuation and analyst targets…")}</p>
      </section>
    );
  }

  const estimate = state.data.fairValue;
  if (!estimate) return null;
  if (!estimate.available) {
    const disagree = estimate.reason === "disagree";
    return (
      <section className="buy-range">
        <h3>{t("Reasonable buy range")}</h3>
        <p className="buy-range-verdict">
          {disagree
            ? t("No range for this stock: the estimates are too far apart to agree on one. The price now is {price}.", { price: formatMoney(estimate.price) })
            : t("No range for this stock: there is too little data. It takes at least two of these: a comparison with peers, its own past valuation, and analyst targets.")}
        </p>
        {disagree && <MethodList methods={estimate.methods} />}
      </section>
    );
  }

  const { price, fairValue, low, high, position, wideSpread, usesSales, methods } = estimate;
  const min = Math.min(low, price) * 0.92;
  const max = Math.max(fairValue, price) * 1.06;
  const at = (value) => `${((value - min) / (max - min)) * 100}%`;

  return (
    <section className="buy-range">
      <h3>{t("Reasonable buy range")}</h3>
      <p className="buy-range-value">
        {t("{low} to {high}", { low: formatMoney(low), high: formatMoney(high) })}
      </p>
      <p className="buy-range-verdict">{t(VERDICTS[position])}</p>

      <div className="buy-range-track" aria-hidden="true">
        <span className="buy-range-zone" style={{ left: at(low), width: `${((high - low) / (max - min)) * 100}%` }} />
        <span className="buy-range-fair" style={{ left: at(fairValue) }} />
        <span className="buy-range-price" style={{ left: at(price) }} />
      </div>
      <ul className="buy-range-key">
        <li><i className="zone" aria-hidden="true" />{t("Buy range")}</li>
        <li><i className="fair" aria-hidden="true" />{t("Fair value {v}", { v: formatMoney(fairValue) })}</li>
        <li><i className="price" aria-hidden="true" />{t("Price now {v}", { v: formatMoney(price) })}</li>
      </ul>

      {(wideSpread || usesSales) && (
        <p className="buy-range-warning">
          {t(usesSales
            ? "Low confidence: no profit is expected, so this leans on sales, a rougher guide."
            : "Low confidence: the estimates below are far apart, so treat this range loosely.")}
        </p>
      )}

      <details>
        <summary>{t("How this is estimated")}</summary>
        <MethodList methods={methods} />
        <p className="factor-note">
          {t(methods.length === 2
            ? "Fair value is the average of the two estimates. The buy range is 10% to 25% below it, to leave room for error. It is a rough guide, not a prediction or personal advice."
            : "Fair value is the middle estimate. The buy range is 10% to 25% below it, to leave room for error. It is a rough guide, not a prediction or personal advice.")}
        </p>
      </details>
    </section>
  );
}
