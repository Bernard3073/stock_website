import { Sparkline } from "./sparkline";
import { formatNumber, formatPercent, getChangeTone } from "../lib/format";
import { useI18n } from "../lib/i18n";

export function MarketStrip({ indices, onSelect }) {
  const { t } = useI18n();
  if (!indices || indices.length === 0) return null;

  return (
    <section className="market-strip" aria-label={t("Market indices")}>
      {indices.map((index) => (
        <button
          key={index.symbol}
          type="button"
          className="market-index"
          onClick={() =>
            onSelect({
              symbol: index.symbol,
              shortName: index.shortName,
              regularMarketPrice: index.price,
              marketChangePercent: index.changePercent
            })
          }
        >
          <span className="market-index-name">{t(index.shortName)}</span>
          <span className="market-index-price">{formatNumber(index.price)}</span>
          <span className={`market-index-change ${getChangeTone(index.changePercent)}`}>
            {formatPercent(index.changePercent)}
          </span>
          <Sparkline spark={index} width={160} height={36} />
        </button>
      ))}
    </section>
  );
}
