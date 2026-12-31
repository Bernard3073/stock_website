"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { trackAnalyticsEvent } from "../lib/analytics";
import { CandlestickChart } from "./trading-chart";
import { FinancialsSection } from "./financials-section";
import { TopBar } from "./top-bar";
import { AnalystInsights } from "./analyst-insights";
import { MarketNews } from "./market-news";
import { MarketStrip } from "./market-strip";
import { Sparkline } from "./sparkline";
import { StockTable } from "./stock-table";
import { PortfolioIdeas } from "./portfolio-ideas";
import { WatchlistSignals } from "./watchlist-signals";
import { formatAge, formatCompact, formatMoney, formatNumber, formatPercent, getChangeTone } from "../lib/format";
import { FactorList } from "./factor-grades";
import { BullBearCase, RatingSummary } from "./ratings";
import { EarningsSection } from "./earnings-section";
import { DividendsSection } from "./dividends-section";
import { BuyRange } from "./buy-range";
import { SignalCard } from "./signal-card";
import { PeersSection, usePeers } from "./peers-section";
import CompanyLogo from "./company-logo";
import { useI18n } from "../lib/i18n";

const SYNC_DEBOUNCE_MS = 600;
const WATCHLIST_PREVIEW = 10;

function watchlistObjectToArray(map) {
  return Object.entries(map).map(([symbol, entry]) => ({
    symbol,
    note: entry?.note || "",
    addedAt: entry?.addedAt || new Date().toISOString()
  }));
}

function watchlistArrayToObject(items) {
  const result = {};
  for (const item of items) {
    if (!item?.symbol) continue;
    result[item.symbol] = {
      note: item.note || "",
      addedAt: item.addedAt || new Date().toISOString()
    };
  }
  return result;
}

function ModalTabbedContent({
  recommendationData,
  chartRange,
  onRangeChange,
  isLoadingChart,
  activeTab,
  setActiveTab,
  onSelectStock
}) {
  const { t, lang, locale } = useI18n();
  const fundamentals = recommendationData.fundamentals;
  const analyst = fundamentals?.analystInsights || null;
  const companyProfile = fundamentals?.companyProfile || null;
  const newsItems = recommendationData.news || [];

  const hasAnalyst = Boolean(analyst);
  const hasProfile = Boolean(companyProfile);
  const hasFundamentals = Boolean(
    fundamentals &&
      ((fundamentals.annualIncome && fundamentals.annualIncome.length > 0) ||
        (fundamentals.annualFinancials && fundamentals.annualFinancials.length > 0))
  );
  const hasNews = newsItems.length > 0;
  const hasSignals = Array.isArray(recommendationData.signals) && recommendationData.signals.length > 0;
  const hasReasoning = Boolean(recommendationData.reasoning);
  const { ratings, dividends, earnings } = recommendationData;
  const pastEarnings = fundamentals?.quarterlyEarnings || [];
  const peers = usePeers(recommendationData.symbol, Boolean(ratings));

  const tabs = [
    { id: "summary", label: "Summary", show: true },
    { id: "analysis", label: "Ratings", show: Boolean(ratings) || hasAnalyst || hasSignals },
    { id: "earnings", label: "Earnings", show: Boolean(earnings) || pastEarnings.length > 0 },
    { id: "dividends", label: "Dividends", show: Boolean(dividends) },
    { id: "peers", label: "Peers", show: Boolean(ratings) },
    { id: "financials", label: "Financials", show: hasFundamentals },
    { id: "news", label: "News", show: hasNews }
  ].filter((tab) => tab.show);

  // Indices are quoted in points, not dollars.
  const formatPrice = recommendationData.symbol?.startsWith("^") ? formatNumber : formatMoney;
  const currentTab = tabs.some((tab) => tab.id === activeTab) ? activeTab : "summary";

  return (
    <div className="recommendation-content">
      <div className="modal-tabs" role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={currentTab === tab.id}
            className={`modal-tab${currentTab === tab.id ? " active" : ""}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {t(tab.label)}
          </button>
        ))}
      </div>

      <div className="modal-tab-panel" role="tabpanel">
        {currentTab === "summary" && (
          <div className="modal-tab-stack">
            <RatingSummary rating={ratings?.rating} analyst={analyst} />
            {ratings && <SignalCard symbol={recommendationData.symbol} state={peers} />}
            {ratings && <BuyRange state={peers} />}
            <CandlestickChart
              history={recommendationData.history || []}
              currentRange={chartRange}
              onRangeChange={onRangeChange}
              isLoading={isLoadingChart}
            />

            <div className="recommendation-metrics">
              <h3>{t("Stock Metrics")}</h3>
              <div className="metrics-grid">
                <div className="metric">
                  <span>{t("Current Price")}</span>
                  <strong>{formatPrice(recommendationData.indicators.price)}</strong>
                </div>
                <div className="metric">
                  <span>{t("Day Change")}</span>
                  <strong className={getChangeTone(recommendationData.indicators.dayChange) === "up" ? "up" : "down"}>
                    {formatPercent(recommendationData.indicators.dayChange)}
                  </strong>
                </div>
                <div className="metric">
                  <span>{t("Volume")}</span>
                  <strong>{formatCompact(recommendationData.indicators.volume, locale)}</strong>
                </div>
                {recommendationData.indicators.pe && (
                  <div className="metric">
                    <span>{t("P/E Ratio")}</span>
                    <strong>{recommendationData.indicators.pe.toFixed(2)}</strong>
                  </div>
                )}
              </div>
            </div>

            {hasProfile && (
              <div className="company-profile">
                <h3>{t("Company Profile")}</h3>
                <div className="company-profile-grid">
                  {companyProfile.sector && (
                    <div className="company-profile-field">
                      <span>{t("Sector")}</span>
                      <strong>{companyProfile.sector}</strong>
                    </div>
                  )}
                  {companyProfile.industry && (
                    <div className="company-profile-field">
                      <span>{t("Industry")}</span>
                      <strong>{companyProfile.industry}</strong>
                    </div>
                  )}
                  {(companyProfile.city || companyProfile.country) && (
                    <div className="company-profile-field">
                      <span>{t("Headquarters")}</span>
                      <strong>
                        {[companyProfile.city, companyProfile.state, companyProfile.country]
                          .filter(Boolean)
                          .join(", ")}
                      </strong>
                    </div>
                  )}
                  {companyProfile.fullTimeEmployees != null && (
                    <div className="company-profile-field">
                      <span>{t("Employees")}</span>
                      <strong>
                        {new Intl.NumberFormat("en-US").format(companyProfile.fullTimeEmployees)}
                      </strong>
                    </div>
                  )}
                  {companyProfile.website && (
                    <div className="company-profile-field">
                      <span>{t("Website")}</span>
                      <a
                        className="company-profile-link"
                        href={companyProfile.website}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {companyProfile.website.replace(/^https?:\/\//, "").replace(/\/$/, "")} ↗
                      </a>
                    </div>
                  )}
                </div>
                {companyProfile.longBusinessSummary && lang !== "en" && (
                  <p className="factor-note">{t("The description below is only available in English.")}</p>
                )}
                {companyProfile.longBusinessSummary && (
                  <p className="company-profile-summary" lang="en">
                    {companyProfile.longBusinessSummary}
                  </p>
                )}
              </div>
            )}

            {/* The day-trading summary is only for symbols we cannot rate, like ETFs. */}
            {hasReasoning && !ratings && (
              <div className="recommendation-reasoning">
                <h3>{t("At a Glance")}</h3>
                <p>{t(recommendationData.reasoning)}</p>
              </div>
            )}
          </div>
        )}

        {currentTab === "news" && hasNews && (
          <div className="modal-news-section">
            <div className="modal-news-header">
              <h3>{t("Latest News")}</h3>
              <span className="modal-news-count">
                {newsItems.length === 1 ? t("1 headline") : t("{n} headlines", { n: newsItems.length })}
              </span>
            </div>
            <div className="modal-news-list">
              {newsItems.map((item, idx) => (
                <a
                  key={`${item.link || idx}-${idx}`}
                  href={item.link}
                  target="_blank"
                  rel="noreferrer"
                  className="modal-news-item"
                >
                  <span className="modal-news-title">{item.title}</span>
                  <span className="modal-news-meta">
                    {item.source}
                    {item.publishedAt ? ` · ${formatAge(item.publishedAt, Date.now(), t, locale)}` : ""}
                  </span>
                </a>
              ))}
            </div>
          </div>
        )}

        {currentTab === "analysis" && (
          <div className="modal-tab-stack">
            <RatingSummary rating={ratings?.rating} analyst={analyst} />
            <BullBearCase thesis={ratings?.thesis} />
            <FactorList
              title="Factor grades"
              factors={ratings?.factors}
              note="Calculated from Yahoo Finance data. Every company is graded on the same scale, with no adjustment for its sector."
            />
            {hasSignals && !ratings && (
              <div className="recommendation-signals">
                <h3>{t("Key Signals")}</h3>
                <ul>
                  {recommendationData.signals.map((signal, idx) => (
                    <li key={idx}>• {t(signal)}</li>
                  ))}
                </ul>
              </div>
            )}
            {hasAnalyst && <AnalystInsights analyst={analyst} />}
          </div>
        )}

        {currentTab === "earnings" && <EarningsSection earnings={earnings} history={pastEarnings} />}

        {currentTab === "dividends" && <DividendsSection dividends={dividends} />}

        {currentTab === "peers" && (
          <PeersSection symbol={recommendationData.symbol} state={peers} onSelect={onSelectStock} />
        )}

        {currentTab === "financials" && (
          <FinancialsSection fundamentals={fundamentals} />
        )}
      </div>

      <div className="recommendation-disclaimer">
        <p>💡 {t("This is an automated analysis for educational purposes only. Always do your own research before making investment decisions.")}</p>
      </div>
    </div>
  );
}

export default function StockDashboard({ initialData, indices = [], topGainers = [], mostActives = [] }) {
  const { t, lang, locale } = useI18n();
  const board = initialData;
  const [news, setNews] = useState({ lang: board.lang, items: board.news || [] });
  const [sparks, setSparks] = useState({});
  const [updatedAt, setUpdatedAt] = useState("");
  const [watchlist, setWatchlist] = useState({});
  const [showFullWatchlist, setShowFullWatchlist] = useState(false);
  const [boardTab, setBoardTab] = useState("trending");
  const [symbolInput, setSymbolInput] = useState("");
  const [symbolSuggestions, setSymbolSuggestions] = useState([]);
  const [isAddingSymbol, setIsAddingSymbol] = useState(false);
  const [isSearchingSymbols, setIsSearchingSymbols] = useState(false);
  const [watchlistMessage, setWatchlistMessage] = useState("");
  const [selectedStock, setSelectedStock] = useState(null);
  const [recommendationData, setRecommendationData] = useState(null);
  const [isLoadingRecommendation, setIsLoadingRecommendation] = useState(false);
  const [recommendationError, setRecommendationError] = useState("");
  const [chartRange, setChartRange] = useState("1mo");
  const [isLoadingChart, setIsLoadingChart] = useState(false);
  const [activeModalTab, setActiveModalTab] = useState("summary");
  const [isWatchlistHydrated, setIsWatchlistHydrated] = useState(false);
  const [watchlistSyncStatus, setWatchlistSyncStatus] = useState("");
  const syncTimerRef = useRef(null);
  const skipNextSyncRef = useRef(true);

  const { data: session, status: sessionStatus } = useSession();
  const isAuthenticated = sessionStatus === "authenticated";
  const userId = session?.user?.id || null;

  useEffect(() => {
    // Reset watchlist state whenever auth status changes.
    skipNextSyncRef.current = true;
    setIsWatchlistHydrated(false);
    setWatchlistSyncStatus("");

    if (sessionStatus === "loading") return;

    if (!isAuthenticated) {
      setWatchlist({});
      setIsWatchlistHydrated(false);
      return;
    }

    let cancelled = false;

    async function hydrate() {
      try {
        const response = await fetch("/api/watchlist", { cache: "no-store" });
        if (!response.ok) throw new Error("watchlist load failed");
        const payload = await response.json();
        if (cancelled) return;
        const items = Array.isArray(payload.items) ? payload.items : [];
        skipNextSyncRef.current = true;
        setWatchlist(watchlistArrayToObject(items));
      } catch {
        if (cancelled) return;
        skipNextSyncRef.current = true;
        setWatchlist({});
        setWatchlistSyncStatus("Could not load watchlist");
      } finally {
        if (!cancelled) setIsWatchlistHydrated(true);
      }
    }

    hydrate();
    return () => { cancelled = true; };
  }, [isAuthenticated, sessionStatus, userId]);

  useEffect(() => {
    if (!isWatchlistHydrated || !isAuthenticated) return;
    if (skipNextSyncRef.current) {
      skipNextSyncRef.current = false;
      return;
    }

    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);

    syncTimerRef.current = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/watchlist", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ entries: watchlistObjectToArray(watchlist) })
        });
        if (!response.ok) throw new Error("sync failed");
        setWatchlistSyncStatus("Saved to your account");
      } catch {
        setWatchlistSyncStatus("Could not save changes — retry shortly");
      }
    }, SYNC_DEBOUNCE_MS);

    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [watchlist, isWatchlistHydrated, isAuthenticated]);

  useEffect(() => {
    const normalizedSymbol = symbolInput.trim();

    if (normalizedSymbol.length < 1) {
      setSymbolSuggestions([]);
      setIsSearchingSymbols(false);
      return undefined;
    }

    const timeoutId = window.setTimeout(async () => {
      setIsSearchingSymbols(true);

      try {
        const response = await fetch(
          `/api/search?query=${encodeURIComponent(normalizedSymbol)}`,
          { cache: "no-store" }
        );
        const payload = await response.json();

        if (!response.ok) {
          throw new Error(payload.message || "Unable to search for stocks.");
        }

        setSymbolSuggestions(payload.matches || []);
      } catch {
        setSymbolSuggestions([]);
      } finally {
        setIsSearchingSymbols(false);
      }
    }, 180);

    return () => window.clearTimeout(timeoutId);
  }, [symbolInput]);

  const boardTabs = useMemo(() => {
    return [
      { id: "trending", label: "Trending", stocks: board.stocks || [] },
      { id: "gainers", label: "Top Gainers", stocks: topGainers || [] },
      { id: "actives", label: "Most Active", stocks: mostActives || [] },
      { id: "signals", label: "My buy / sell signals", stocks: Object.keys(watchlist) },
      { id: "ideas", label: "AI ideas", stocks: isAuthenticated ? Object.keys(watchlist) : [] }
    ].filter((tab) => tab.stocks.length > 0);
  }, [board.stocks, topGainers, mostActives, watchlist, isAuthenticated]);

  const activeBoard = useMemo(() => {
    return boardTabs.find((tab) => tab.id === boardTab) || boardTabs[0] || null;
  }, [boardTabs, boardTab]);

  const boardStocks = useMemo(() => {
    const bySymbol = new Map();
    for (const stock of [...board.stocks, ...topGainers, ...mostActives]) {
      if (stock?.symbol && !bySymbol.has(stock.symbol)) bySymbol.set(stock.symbol, stock);
    }
    return [...bySymbol.values()];
  }, [board.stocks, topGainers, mostActives]);

  const sparkKey = useMemo(() => {
    const symbols = new Set([...boardStocks.map((s) => s.symbol), ...Object.keys(watchlist)]);
    return [...symbols].sort().join(",");
  }, [boardStocks, watchlist]);

  // Mini charts load after the page so they never delay the first render. They
  // also supply prices for watchlist symbols that are not on today's board.
  useEffect(() => {
    if (!sparkKey) return undefined;
    const controller = new AbortController();
    fetch(`/api/spark?symbols=${encodeURIComponent(sparkKey)}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => payload && setSparks((current) => ({ ...current, ...payload.sparks })))
      .catch(() => {}); // charts are optional; the table works without them
    return () => controller.abort();
  }, [sparkKey]);

  // The server sends headlines in the page's language; switching fetches the other set.
  useEffect(() => {
    if (lang === news.lang) return undefined;
    const controller = new AbortController();
    const symbols = board.stocks.slice(0, 6).map((stock) => stock.symbol).join(",");
    fetch(`/api/news?symbols=${encodeURIComponent(symbols)}&lang=${lang}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => payload && setNews({ lang, items: payload.news }))
      .catch(() => {}); // the headlines already shown stay
    return () => controller.abort();
  }, [lang, news.lang, board.stocks]);

  // Formatted in the visitor's time zone, so only after hydration.
  useEffect(() => {
    setUpdatedAt(
      new Date(board.fetchedAt).toLocaleString(lang === "en" ? undefined : locale, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit"
      })
    );
  }, [board.fetchedAt, lang, locale]);

  useEffect(() => {
    if (!selectedStock) return undefined;
    function closeOnEscape(event) {
      if (event.key === "Escape") closeRecommendation();
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [selectedStock]);

  const watchlistStocks = useMemo(() => {
    return Object.entries(watchlist)
      .sort(([, left], [, right]) => right.addedAt.localeCompare(left.addedAt))
      .map(([symbol]) => {
        const stock = boardStocks.find((entry) => entry.symbol === symbol);
        const spark = sparks[symbol];
        return {
          ...stock,
          symbol,
          shortName: stock?.shortName || symbol,
          regularMarketPrice: stock?.regularMarketPrice ?? spark?.price,
          marketChangePercent: stock?.marketChangePercent ?? spark?.changePercent
        };
      });
  }, [boardStocks, sparks, watchlist]);

  function toggleWatchlist(symbol) {
    setWatchlist((current) => {
      if (current[symbol]) {
        const next = { ...current };
        delete next[symbol];
        return next;
      }

      return {
        ...current,
        [symbol]: {
          note: "",
          addedAt: new Date().toISOString()
        }
      };
    });
  }

  async function addSymbolToWatchlist(event) {
    event.preventDefault();

    const normalizedSymbol = symbolInput.trim().toUpperCase();

    if (!normalizedSymbol) {
      setWatchlistMessage("Enter a stock symbol to add.");
      return;
    }

    if (watchlist[normalizedSymbol]) {
      setWatchlistMessage(`${normalizedSymbol} is already in your watchlist.`);
      setSymbolInput("");
      return;
    }

    setIsAddingSymbol(true);
    setWatchlistMessage("");

    try {
      const response = await fetch(`/api/quote?symbol=${encodeURIComponent(normalizedSymbol)}`);
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.message || "Unable to find that stock symbol.");
      }

      setWatchlist((current) => ({
        ...current,
        [payload.symbol]: {
          note: current[payload.symbol]?.note || "",
          addedAt: new Date().toISOString()
        }
      }));
      setWatchlistMessage(`${payload.symbol} added to your watchlist.`);
      setSymbolInput("");
      setSymbolSuggestions([]);
    } catch (error) {
      setWatchlistMessage(
        error instanceof Error ? error.message : "Unable to add that stock right now."
      );
    } finally {
      setIsAddingSymbol(false);
    }
  }

  function selectSuggestion(suggestion) {
    setSymbolInput(suggestion.symbol);
    setSymbolSuggestions([]);
    setWatchlistMessage("");
  }

  async function handleRangeChange(range) {
    if (!selectedStock || range === chartRange || isLoadingChart) return;
    setChartRange(range);
    setIsLoadingChart(true);
    try {
      const response = await fetch(
        `/api/analytics?symbol=${encodeURIComponent(selectedStock.symbol)}&range=${range}&skipFundamentals=true&skipNews=true`,
        { cache: "no-store" }
      );
      if (!response.ok) throw new Error("Unable to fetch chart data");
      const data = await response.json();
      setRecommendationData(prev => ({
        ...prev,
        history: data.history,
        chartRange: data.chartRange
      }));
    } catch {
      // keep existing chart data on error
    } finally {
      setIsLoadingChart(false);
    }
  }

  async function loadStockRecommendation(stock) {
    setSelectedStock(stock);
    setChartRange("1mo");
    setActiveModalTab("summary");
    setIsLoadingRecommendation(true);
    setRecommendationError("");
    setRecommendationData(null);

    // Track the click event
    trackAnalyticsEvent("stock_clicked", {
      symbol: stock.symbol,
      name: stock.shortName,
      price: stock.regularMarketPrice,
      change: stock.marketChangePercent
    });

    try {
      const response = await fetch(`/api/analytics?symbol=${encodeURIComponent(stock.symbol)}&lang=${lang}`);
      
      if (!response.ok) {
        throw new Error("Unable to fetch recommendation");
      }

      const data = await response.json();
      setRecommendationData({
        ...data.analysis,
        history: data.history,
        chartRange: data.chartRange,
        symbol: data.symbol,
        fundamentals: data.fundamentals,
        ratings: data.ratings,
        dividends: data.dividends,
        earnings: data.earnings,
        news: data.news || []
      });
      
      // Track successful recommendation view
      trackAnalyticsEvent("recommendation_viewed", {
        symbol: stock.symbol,
        recommendation: data.analysis.recommendation,
        confidence: data.analysis.confidence
      });
    } catch (error) {
      setRecommendationError(
        error instanceof Error ? error.message : "Unable to load recommendation"
      );
      trackAnalyticsEvent("recommendation_error", {
        symbol: stock.symbol,
        error: error instanceof Error ? error.message : "Unknown error"
      });
    } finally {
      setIsLoadingRecommendation(false);
    }
  }

  function closeRecommendation() {
    setSelectedStock(null);
    setRecommendationData(null);
    setRecommendationError("");
  }

  return (
    <>
      <TopBar
        watchlistStocks={watchlistStocks}
        onStockSelect={loadStockRecommendation}
      />
      <main className="page-shell" id="top">
        <h1 className="visually-hidden">{t("Market overview")}</h1>
        <MarketStrip indices={indices} onSelect={loadStockRecommendation} />

        {board.source === "Curated fallback list" && (
          <p className="sample-notice" role="status">
            {t("Live prices are unavailable right now. The board shows sample figures, not current prices.")}
          </p>
        )}

        <div className="content-grid">
        <section className="board-column" aria-label={t("Market movers")}>
          <div className="board-header">
            <div className="board-tabs" role="tablist" aria-label={t("Market lists")}>
              {boardTabs.map((tab) => {
                const isActive = activeBoard && activeBoard.id === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`board-tab${isActive ? " active" : ""}`}
                    onClick={() => setBoardTab(tab.id)}
                  >
                    {t(tab.label)}
                  </button>
                );
              })}
            </div>
            <p className="board-updated">{updatedAt ? t("Updated {time}", { time: updatedAt }) : ""}</p>
          </div>
          {activeBoard?.id === "signals" ? (
            <WatchlistSignals stocks={watchlistStocks} onSelect={loadStockRecommendation} />
          ) : activeBoard?.id === "ideas" ? (
            <PortfolioIdeas
              stocks={watchlistStocks}
              watchlist={watchlist}
              onSelect={loadStockRecommendation}
              onToggle={toggleWatchlist}
            />
          ) : (
          <StockTable
            stocks={activeBoard ? activeBoard.stocks : []}
            sparks={sparks}
            watchlist={watchlist}
            canTrack={isAuthenticated}
            onSelect={loadStockRecommendation}
            onToggle={toggleWatchlist}
          />
          )}
        </section>

        <aside className="side-column">
          <section className="side-section" aria-labelledby="watchlist-heading">
          <div className="side-heading">
            <h2 id="watchlist-heading">{t("Watchlist")}</h2>
            {watchlistSyncStatus ? (
              <span className="watchlist-sync-status" role="status">{t(watchlistSyncStatus)}</span>
            ) : null}
          </div>

          {!isAuthenticated ? (
            <div className="watchlist-signin-card">
              <p className="watchlist-signin-headline">
                {t("Sign in to save your watchlist")}
              </p>
              <p className="watchlist-signin-copy">
                {t("Create a free account or continue with Google to save symbols and notes that follow you across devices.")}
              </p>
              <Link href="/login" className="watchlist-signin-btn">
                {t("Sign in or create account")}
              </Link>
            </div>
          ) : (
            <>
              <form className="watchlist-form" onSubmit={addSymbolToWatchlist}>
                <div className="watchlist-form-row">
                  <div className="watchlist-input-wrap">
                    <input
                      id="watchlist-symbol"
                      aria-label={t("Add a symbol to your watchlist")}
                      value={symbolInput}
                      onChange={(event) => setSymbolInput(event.target.value.toUpperCase())}
                      onBlur={() => window.setTimeout(() => setSymbolSuggestions([]), 120)}
                      placeholder={t("Add a symbol")}
                      maxLength={32}
                      autoComplete="off"
                    />
                    {(symbolSuggestions.length > 0 || isSearchingSymbols) && (
                      <div className="suggestions-list" role="listbox" aria-label={t("Stock suggestions")}>
                        {isSearchingSymbols && symbolSuggestions.length === 0 ? (
                          <div className="suggestion-item muted">{t("Searching…")}</div>
                        ) : (
                          symbolSuggestions.map((suggestion) => (
                            <button
                              className="suggestion-item"
                              key={`${suggestion.symbol}-${suggestion.exchange}`}
                              onMouseDown={(event) => {
                                event.preventDefault();
                                selectSuggestion(suggestion);
                              }}
                              type="button"
                            >
                              <span className="suggestion-symbol">{suggestion.symbol}</span>
                              <span className="suggestion-name">{suggestion.shortName}</span>
                              <span className="suggestion-meta">{suggestion.exchange}</span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                  <button className="watchlist-add" type="submit" disabled={isAddingSymbol}>
                    {t(isAddingSymbol ? "Adding…" : "Add")}
                  </button>
                </div>
                {watchlistMessage ? <p className="status-copy">{t(watchlistMessage)}</p> : null}
              </form>

              {watchlistStocks.length === 0 ? (
                <p className="watchlist-empty">
                  {t("Your watchlist is empty. Add a symbol above, or use the star on any stock.")}
                </p>
              ) : (
                <>
                <ul className="watchlist-list" id="watchlist-items">
                  {(showFullWatchlist ? watchlistStocks : watchlistStocks.slice(0, WATCHLIST_PREVIEW)).map((stock) => (
                    <li key={stock.symbol}>
                      <button
                        type="button"
                        className="watchlist-item"
                        onClick={() => loadStockRecommendation(stock)}
                        title={t("Open analysis for {symbol}", { symbol: stock.symbol })}
                      >
                        <strong>{stock.symbol}</strong>
                        <Sparkline spark={sparks[stock.symbol]} width={72} height={26} />
                        <span className="watchlist-quote">
                          {formatMoney(stock.regularMarketPrice)}
                          <span className={getChangeTone(stock.marketChangePercent)}>
                            {formatPercent(stock.marketChangePercent)}
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        className="watchlist-remove"
                        onClick={() => toggleWatchlist(stock.symbol)}
                        aria-label={t("Remove {symbol} from watchlist", { symbol: stock.symbol })}
                        title={t("Remove {symbol}", { symbol: stock.symbol })}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
                {watchlistStocks.length > WATCHLIST_PREVIEW && (
                  <button
                    type="button"
                    className="watchlist-toggle"
                    aria-expanded={showFullWatchlist}
                    aria-controls="watchlist-items"
                    onClick={(event) => {
                      setShowFullWatchlist(!showFullWatchlist);
                      // Collapsing from far down the list would otherwise strand the reader below it.
                      if (showFullWatchlist) {
                        event.currentTarget.closest("section").scrollIntoView({ block: "start" });
                      }
                    }}
                  >
                    {showFullWatchlist ? t("Show less") : t("Show all {n}", { n: watchlistStocks.length })}
                  </button>
                )}
                </>
              )}
            </>
          )}
          </section>

        </aside>

        <MarketNews items={news.items} stocks={boardStocks} onSelect={loadStockRecommendation} />
        </div>

      {selectedStock && (
        <div className="recommendation-modal-overlay" onClick={closeRecommendation}>
          <div className="recommendation-modal" role="dialog" aria-modal="true" aria-label={t("{symbol} analysis", { symbol: selectedStock.symbol })} onClick={(e) => e.stopPropagation()}>
            <div className="recommendation-header">
              <div className="recommendation-identity">
                <CompanyLogo
                  symbol={selectedStock.symbol}
                  name={selectedStock.shortName}
                  domain={
                    recommendationData?.fundamentals?.companyProfile?.domain ||
                    selectedStock.domain
                  }
                  size={44}
                />
                <div>
                  <h2>{selectedStock.symbol}</h2>
                  <p>{t(selectedStock.shortName)}</p>
                </div>
              </div>
              <button className="close-button" aria-label={t("Close")} onClick={closeRecommendation}>✕</button>
            </div>

            {isLoadingRecommendation ? (
              <div className="recommendation-loading">
                <p>{t("Analyzing stock data…")}</p>
              </div>
            ) : recommendationError ? (
              <div className="recommendation-error">
                <p>⚠️ {t(recommendationError)}</p>
              </div>
            ) : recommendationData ? (
              <ModalTabbedContent
                recommendationData={recommendationData}
                chartRange={chartRange}
                onRangeChange={handleRangeChange}
                isLoadingChart={isLoadingChart}
                activeTab={activeModalTab}
                setActiveTab={setActiveModalTab}
                onSelectStock={loadStockRecommendation}
              />
            ) : null}
          </div>
        </div>
      )}
      </main>
    </>
  );
}