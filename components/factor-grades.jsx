"use client";

import { getSeekingAlphaLinks } from "../lib/seeking-alpha";

export function FactorGrades({ factors }) {
  if (!factors) return null;

  return (
    <section className="factor-section">
      <h3>Factor Grades</h3>
      <ul className="factor-list">
        {factors.map((factor) => (
          <li key={factor.id} className="factor-row">
            <span
              className={`factor-grade ${factor.grade ? `grade-${factor.grade[0].toLowerCase()}` : "grade-none"}`}
              aria-label={factor.grade ? `Grade ${factor.grade}` : "Not graded"}
            >
              {factor.grade || "–"}
            </span>
            <div className="factor-body">
              <h4>{factor.label}</h4>
              {!factor.grade && <p className="factor-note">Not enough data to grade</p>}
              <dl className="factor-metrics">
                {factor.metrics.map((m) => (
                  <div key={m.label}>
                    <dt>{m.label}</dt>
                    <dd>{m.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </li>
        ))}
      </ul>
      <p className="factor-note">
        Our own grades, calculated from Yahoo Finance data. They are not Seeking Alpha ratings.
        Every company is graded on the same scale, with no adjustment for its sector.
      </p>
    </section>
  );
}

export function SeekingAlphaLinks({ symbol, isEquity }) {
  const links = getSeekingAlphaLinks(symbol, isEquity);
  if (links.length === 0) return null;

  return (
    <section className="factor-section">
      <h3>{symbol} on Seeking Alpha</h3>
      <div className="sa-links">
        {links.map((link) => (
          <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
            {link.label} ↗
          </a>
        ))}
      </div>
      <p className="factor-note">Some pages need a Seeking Alpha subscription.</p>
    </section>
  );
}
