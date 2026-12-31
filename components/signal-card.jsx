"use client";

import { GradeBadge } from "./factor-grades";
import { useI18n } from "../lib/i18n";
import { SignalHistory } from "./signal-change";
import { LABELS, SIGNAL_PARTS } from "./watchlist-signals";

/** The combined signal in the stock window. `state` is the /api/peers request. */
export function SignalCard({ symbol, state }) {
  const { t } = useI18n();
  const signal = state.data?.signal;
  if (state.status !== "done" || !signal) return null;
  return (
    <section className="buy-range signal-card">
      <h3>{t("Overall signal")}</h3>
      <p className="signal-card-verdict">
        <span className={`signal ${signal.label}`}>{t(LABELS[signal.label])}</span>
        <span>{t("{score} out of 5", { score: signal.score.toFixed(2) })}</span>
        {signal.lowConfidence && <span className="factor-note">{t("Low confidence")}</span>}
      </p>
      {signal.tooExpensive && (
        <p>{t("The score alone would be a Buy, but the price looks too high, so this is held at Hold.")}</p>
      )}
      <ul className="signal-parts">
        {SIGNAL_PARTS.map(([id, label]) => {
          const part = signal.parts.find((entry) => entry.id === id);
          return (
            <li key={id}>
              <GradeBadge grade={part.grade} small />
              <div>
                <strong>{t(label)}</strong> {part.share > 0 && <small>{part.share}%</small>}
                <p>{t(part.detail || (id === "news" ? "No clearly good or bad news in the last 14 days" : id === "debt" ? "Not graded for banks and lenders, or no data" : "Not enough data to grade"))}</p>
                {part.headlines.map((item) => (
                  <a key={item.link} href={item.link} target="_blank" rel="noopener noreferrer">{item.title}</a>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      <SignalHistory symbol={symbol} label={signal.label} price={state.data.fairValue?.price} />
      <p className="factor-note">
        {t("Rough, untested rules, not a prediction or personal advice. News is judged from headlines by simple word rules and can be wrong.")}
      </p>
    </section>
  );
}
