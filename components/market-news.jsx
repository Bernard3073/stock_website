"use client";

import { useEffect, useState } from "react";
import { formatAge, formatPercent, getChangeTone } from "../lib/format";
import { useI18n } from "../lib/i18n";

// Google News appends " - Publisher" to titles; the publisher is shown separately.
function cleanTitle(title, source) {
  const suffix = ` - ${source}`;
  return source && title.endsWith(suffix) ? title.slice(0, -suffix.length) : title;
}

export function MarketNews({ items, stocks, onSelect }) {
  const { t, lang, locale } = useI18n();
  // Ages depend on the visitor's clock, so fill them in after hydration.
  const [now, setNow] = useState(null);
  useEffect(() => setNow(Date.now()), [items]);

  if (items.length === 0) return null;

  return (
    <section className="news-column" aria-labelledby="news-heading">
      <h2 id="news-heading">{t("Latest news")}</h2>
      <ul className="news-list">
        {items.map((item, index) => {
          const stock = stocks.find((s) => s.symbol === item.symbol);
          return (
            <li key={`${item.link}-${index}`}>
              <a href={item.link} target="_blank" rel="noreferrer">
                {cleanTitle(item.title, item.source)}
              </a>
              <p>
                <button
                  type="button"
                  title={t("Open analysis for {symbol}", { symbol: item.symbol })}
                  onClick={() => onSelect(stock || { symbol: item.symbol, shortName: item.symbol })}
                >
                  {item.symbol}
                  {stock && (
                    <span className={getChangeTone(stock.marketChangePercent)}>
                      {formatPercent(stock.marketChangePercent)}
                    </span>
                  )}
                </button>
                <span>
                  {item.source}
                  {now && item.publishedAt ? `${lang === "zh-TW" ? "，" : ", "}${formatAge(item.publishedAt, now, t, locale)}` : ""}
                </span>
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
