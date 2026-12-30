"use client";

import { ratingLabel } from "../lib/factor-grades";
import { useI18n } from "../lib/i18n";

function RatingCard({ title, score, detail }) {
  const { t } = useI18n();
  const label = ratingLabel(score);
  return (
    <div className="rating-card">
      <span className="rating-card-title">{t(title)}</span>
      <strong className={`rating-label ${label.toLowerCase().replace(" ", "-")}`}>{t(label)}</strong>
      <span className="rating-card-score">{t("{score} out of 5", { score: score.toFixed(2) })}</span>
      <div className="rating-scale" aria-hidden="true">
        <span style={{ left: `${((score - 1) / 4) * 100}%` }} />
      </div>
      <span className="rating-card-detail">{t(detail)}</span>
    </div>
  );
}

/** Our computed rating beside the Wall Street consensus, both 1 (sell) to 5 (buy). */
export function RatingSummary({ rating, analyst }) {
  const { t } = useI18n();
  // Yahoo's mean runs from 1 (strong buy) to 5 (sell), so flip it.
  const street = analyst?.recommendationMean ? 6 - analyst.recommendationMean : null;
  if (!rating && street === null) return null;

  return (
    <section className="rating-cards" aria-label={t("Ratings")}>
      {rating && (
        <RatingCard title="Quant rating" score={rating.score} detail="Average of our factor grades" />
      )}
      {street !== null && (
        <RatingCard
          title="Wall Street analysts"
          score={street}
          detail={analyst.numberOfAnalysts ? `${analyst.numberOfAnalysts} analysts` : "Analyst consensus"}
        />
      )}
    </section>
  );
}

function CaseColumn({ title, points, empty }) {
  const { t } = useI18n();
  return (
    <div>
      <h3>{t(title)}</h3>
      {points.length > 0 ? (
        <ul>
          {points.map((point) => (
            <li key={point}>{t(point)}</li>
          ))}
        </ul>
      ) : (
        <p>{t(empty)}</p>
      )}
    </div>
  );
}

export function BullBearCase({ thesis }) {
  const { t } = useI18n();
  if (!thesis) return null;
  return (
    <section>
      <div className="case-columns">
        <CaseColumn title="Bull case" points={thesis.bull} empty="No metric stands out as a clear strength." />
        <CaseColumn title="Bear case" points={thesis.bear} empty="No metric stands out as a clear weakness." />
      </div>
      <p className="factor-note">{t("Written automatically from the numbers on this page.")}</p>
    </section>
  );
}
