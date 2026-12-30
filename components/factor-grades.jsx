"use client";

import { useI18n } from "../lib/i18n";

export function GradeBadge({ grade, small = false }) {
  const { t } = useI18n();
  return (
    <span
      className={`factor-grade ${grade ? `grade-${grade[0].toLowerCase()}` : "grade-none"}${small ? " small" : ""}`}
      aria-label={grade ? t("Grade {grade}", { grade }) : t("Not graded")}
    >
      {grade || "–"}
    </span>
  );
}

export function FactorList({ title, factors, note }) {
  const { t } = useI18n();
  if (!factors || factors.length === 0) return null;

  return (
    <section className="factor-section">
      <h3>{t(title)}</h3>
      <ul className="factor-list">
        {factors.map((factor) => (
          <li key={factor.id} className="factor-row">
            <GradeBadge grade={factor.grade} />
            <div className="factor-body">
              <h4>{t(factor.label)}</h4>
              {!factor.grade && <p className="factor-note">{t("Not enough data to grade")}</p>}
              <dl className="factor-metrics">
                {factor.metrics.map((m) => (
                  <div key={m.label}>
                    <dt>{t(m.label)}</dt>
                    <dd>{t(m.value)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </li>
        ))}
      </ul>
      {note && <p className="factor-note">{t(note)}</p>}
    </section>
  );
}
