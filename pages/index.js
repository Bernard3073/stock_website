import Head from "next/head";
import StockDashboard from "../components/stock-dashboard";
import { getMostActives, getTopGainers, getTrendingStocks } from "../lib/stocks";
import { getMarketIndices } from "../lib/spark";
import { LANG_COOKIE, normalizeLang } from "../lib/lang";
import { useI18n } from "../lib/i18n";

const TOP_LIST_SIZE = 12;

function deriveTopGainers(stocks) {
  return stocks
    .filter((stock) => typeof stock.marketChangePercent === "number")
    .slice()
    .sort((a, b) => b.marketChangePercent - a.marketChangePercent)
    .slice(0, TOP_LIST_SIZE)
    .map((stock, index) => ({ ...stock, rank: index + 1 }));
}

function deriveMostActives(stocks) {
  return stocks
    .filter((stock) => typeof stock.regularMarketVolume === "number")
    .slice()
    .sort((a, b) => b.regularMarketVolume - a.regularMarketVolume)
    .slice(0, TOP_LIST_SIZE)
    .map((stock, index) => ({ ...stock, rank: index + 1 }));
}

export default function HomePage({ initialData, indices, topGainers, mostActives }) {
  const { t } = useI18n();
  return (
    <>
      <Head>
        <title>Market Current</title>
        <meta
          name="description"
          content={t("Track the most active trending stocks each day and keep a personal watchlist.")}
        />
      </Head>
      <StockDashboard
        initialData={initialData}
        indices={indices}
        topGainers={topGainers}
        mostActives={mostActives}
      />
    </>
  );
}

export async function getServerSideProps({ req }) {
  const lang = normalizeLang(req.cookies[LANG_COOKIE]);
  const [initialData, gainers, actives, indices] = await Promise.all([
    getTrendingStocks(lang),
    getTopGainers(TOP_LIST_SIZE).catch(() => []),
    getMostActives(TOP_LIST_SIZE).catch(() => []),
    getMarketIndices().catch(() => [])
  ]);

  return {
    props: {
      lang,
      initialData,
      indices,
      topGainers: gainers.length > 0 ? gainers : deriveTopGainers(initialData.stocks || []),
      mostActives: actives.length > 0 ? actives : deriveMostActives(initialData.stocks || [])
    }
  };
}
