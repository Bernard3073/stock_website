import Link from "next/link";
import CompanyLogo from "./company-logo";
import { Sparkline } from "./sparkline";
import { formatCompact, formatMoney, formatPercent, getChangeTone } from "../lib/format";
import { useI18n } from "../lib/i18n";

function DayRange({ low, high, price }) {
  if (typeof low !== "number" || typeof high !== "number" || high <= low) {
    return <span className="day-range-empty">--</span>;
  }
  const position =
    typeof price === "number" ? Math.max(0, Math.min(100, ((price - low) / (high - low)) * 100)) : null;
  return (
    <div className="day-range">
      <span className="day-range-track">
        {position !== null && <span className="day-range-marker" style={{ left: `${position}%` }} />}
      </span>
      <span>{formatMoney(low)}</span>
      <span>{formatMoney(high)}</span>
    </div>
  );
}

function StarIcon({ filled }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"}
      stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z" />
    </svg>
  );
}

export function StockTable({ stocks, sparks, watchlist, canTrack, onSelect, onToggle }) {
  const { t, locale } = useI18n();
  return (
    <table className="stock-table">
      <thead>
        <tr>
          <th scope="col">{t("Company")}</th>
          <th scope="col" className="num">{t("Price")}</th>
          <th scope="col" className="num">{t("Change")}</th>
          <th scope="col" className="col-chart">{t("Today")}</th>
          <th scope="col" className="num col-volume">{t("Volume")}</th>
          <th scope="col" className="col-range">{t("Day range")}</th>
          <th scope="col"><span className="visually-hidden">{t("Watchlist")}</span></th>
        </tr>
      </thead>
      <tbody>
        {stocks.map((stock) => {
          const isTracked = Boolean(watchlist[stock.symbol]);
          return (
            <tr key={stock.symbol} onClick={() => onSelect(stock)}>
              <td>
                <div className="stock-company">
                  <CompanyLogo symbol={stock.symbol} name={stock.shortName} domain={stock.domain} size={36} />
                  <div className="stock-company-text">
                    <button
                      type="button"
                      className="stock-symbol"
                      aria-label={t("Open analysis for {symbol}", { symbol: stock.symbol })}
                      onClick={(event) => {
                        event.stopPropagation();
                        onSelect(stock);
                      }}
                    >
                      {stock.symbol}
                    </button>
                    <span title={stock.shortName}>{stock.shortName}</span>
                  </div>
                </div>
              </td>
              <td className="num stock-price">{formatMoney(stock.regularMarketPrice)}</td>
              <td className="num">
                <span className={`change ${getChangeTone(stock.marketChangePercent)}`}>
                  {formatPercent(stock.marketChangePercent)}
                </span>
              </td>
              <td className="col-chart"><Sparkline spark={sparks[stock.symbol]} /></td>
              <td className="num col-volume">{formatCompact(stock.regularMarketVolume, locale)}</td>
              <td className="col-range">
                <DayRange
                  low={stock.regularMarketDayLow}
                  high={stock.regularMarketDayHigh}
                  price={stock.regularMarketPrice}
                />
              </td>
              <td className="col-star" onClick={(event) => event.stopPropagation()}>
                {canTrack ? (
                  <button
                    type="button"
                    className={`star-button${isTracked ? " active" : ""}`}
                    aria-pressed={isTracked}
                    aria-label={t("{symbol} in watchlist", { symbol: stock.symbol })}
                    title={t(isTracked ? "Remove from watchlist" : "Add to watchlist")}
                    onClick={() => onToggle(stock.symbol)}
                  >
                    <StarIcon filled={isTracked} />
                  </button>
                ) : (
                  <Link
                    href="/login"
                    className="star-button"
                    aria-label={t("Sign in to add {symbol} to your watchlist", { symbol: stock.symbol })}
                    title={t("Sign in to use the watchlist")}
                  >
                    <StarIcon />
                  </Link>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
