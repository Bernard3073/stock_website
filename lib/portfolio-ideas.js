import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { getStockSnapshot } from "./stocks";

const MODEL = "claude-opus-5-6";
const MAX_STOCKS = 60;
const PARALLEL = 6;
const SYMBOL = /^[A-Z0-9][A-Z0-9.^=-]{0,14}$/;

const Point = z.object({
  title: z.string().describe("At most 8 words"),
  detail: z.string().describe("One or two short sentences"),
  symbols: z.array(z.string()).describe("Watchlist tickers this point is about, at most 6")
});

const Report = z.object({
  summary: z.string().describe("Two or three sentences on what this watchlist is, taken as a whole"),
  strengths: z.array(Point).describe("2 or 3 points"),
  risks: z.array(Point).describe("2 to 4 points, the most important first"),
  ideas: z
    .array(
      z.object({
        symbol: z.string().describe("Ticker as Yahoo Finance writes it, such as BRK-B"),
        company: z.string().describe("Company name in English as listed on the exchange"),
        reason: z.string().describe("One or two sentences: what it would add to this watchlist"),
        risk: z.string().describe("One sentence: the main thing that could go wrong")
      })
    )
    .describe("8 stocks that are not in the watchlist, the best fit first")
});

const SYSTEM = `You write the portfolio review on a stock research website. The reader follows the stocks in the watchlist you are given and wants two things: an honest analysis of the group, and other stocks worth researching as possible buys.

What the data is:
- One line per stock from Yahoo Finance, fetched just now. "rating" is the site's own score from 1 (strong sell) to 5 (strong buy), and the letter grades are the parts of it.
- There are no share counts, purchase prices or personal details, so you do not know how much of anything the reader owns. Talk about how many of the stocks share something, never about percentages of their money.

Analysis: look at what a list of tickers hides, such as businesses that depend on the same customers, spending or interest rates, sectors that are missing, and stocks whose grades are weak. Name the stocks. Use figures only when they are in the data.

Ideas: choose established companies listed on a US exchange that would fill a gap in this group or are stronger than a similar stock in it. Spread them over at least four sectors. No funds, no other share class of a company in the list. Your knowledge of these companies has a cutoff date and the site shows live prices beside each idea, so give reasons that rest on the business and do not state prices, valuations or recent events.

Write in plain words for someone who is not a finance professional. Do not tell the reader to buy or sell, promise returns, or add a disclaimer, because the page already has one.`;

/** Runs `work` over the items a few at a time; an item that fails gives null. */
async function mapLimited(items, work) {
  const results = new Array(items.length).fill(null);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index]).catch(() => null);
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, run));
  return results;
}

function describe(stock) {
  if (stock.type !== "EQUITY") return `${stock.symbol} | ${stock.name} | fund (${stock.type})`;
  const percent = (value) => (value === null ? "n/a" : `${(value * 100).toFixed(0)}%`);
  const grades = Object.entries(stock.grades).map(([id, grade]) => `${id} ${grade || "n/a"}`);
  return [
    stock.symbol,
    stock.name,
    `${stock.sector || "unknown sector"} / ${stock.industry || "unknown industry"}`,
    `market cap ${stock.marketCap ? `$${(stock.marketCap / 1e9).toFixed(1)}B` : "n/a"}`,
    `forward P/E ${stock.forwardPE ? stock.forwardPE.toFixed(1) : "n/a"}`,
    `revenue growth ${percent(stock.revenueGrowth)}`,
    `net margin ${percent(stock.netMargin)}`,
    `beta ${stock.beta === null ? "n/a" : stock.beta.toFixed(2)}`,
    `1-year price change ${percent(stock.yearChange)}`,
    `rating ${stock.rating ? stock.rating.score.toFixed(2) : "n/a"}`,
    grades.join(", ")
  ].join(" | ");
}

const COMMON_WORDS = new Set(
  "the and of inc incorporated corp corporation co company companies group holding holdings ltd limited plc sa nv ag se class common stock".split(" ")
);
const words = (name) =>
  String(name || "")
    .toLowerCase()
    .replace(/['’.]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1 && !COMMON_WORDS.has(word));

/** A ticker can be misremembered, so it has to belong to the company that was meant. */
export function isSameCompany(meant, listed) {
  const found = new Set(words(listed));
  const expected = words(meant);
  // Also covers names that differ only in spacing, such as Exxon Mobil and ExxonMobil.
  if (expected.length > 0 && words(listed).join("") === expected.join("")) return true;
  return expected.filter((word) => found.has(word)).length > expected.length / 2;
}

export function cleanSymbols(symbols) {
  return [...new Set(symbols)].filter((symbol) => SYMBOL.test(symbol)).sort().slice(0, MAX_STOCKS);
}

/** Claude's analysis of a watchlist, with ideas checked against Yahoo. */
export async function createPortfolioReport(symbols, lang) {
  const stocks = (await mapLimited(symbols, getStockSnapshot)).filter(Boolean);
  if (stocks.length < Math.max(1, symbols.length / 2)) throw new Error("Too little market data");

  const sectors = {};
  for (const stock of stocks) {
    const sector = stock.type === "EQUITY" ? stock.sector || "Other" : "Funds";
    (sectors[sector] ||= []).push(stock.symbol);
  }

  const client = new Anthropic({ timeout: 200_000, maxRetries: 0 });
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: SYSTEM,
    output_config: { effort: "medium", format: betaZodOutputFormat(Report) },
    messages: [
      {
        role: "user",
        content: `<watchlist>\n${stocks.map(describe).join("\n")}\n</watchlist>\n\nWrite every text field${
          lang === "zh-TW"
            ? " in Traditional Chinese as used in Taiwan, keeping tickers and the company field in English"
            : " in English"
        }.`
      }
    ]
  });
  if (response.stop_reason !== "end_turn" || !response.parsed_output) {
    throw new Error(`No usable answer: ${response.stop_reason}`);
  }
  const report = response.parsed_output;

  const owned = new Set(symbols);
  const candidates = [];
  for (const idea of report.ideas) {
    const symbol = idea.symbol.trim().toUpperCase().replace(".", "-");
    if (!SYMBOL.test(symbol) || owned.has(symbol)) continue;
    owned.add(symbol);
    candidates.push({ ...idea, symbol });
  }
  const checked = await mapLimited(candidates, (idea) => getStockSnapshot(idea.symbol));
  const ideas = candidates.flatMap((idea, index) => {
    const stock = checked[index];
    if (stock?.type !== "EQUITY" || !isSameCompany(idea.company, stock.name)) return [];
    return [{ symbol: idea.symbol, name: stock.name, sector: stock.sector, reason: idea.reason, risk: idea.risk }];
  });

  const known = new Set(symbols);
  const points = (list) =>
    list.map((point) => ({ ...point, symbols: point.symbols.filter((symbol) => known.has(symbol)) }));
  return {
    summary: report.summary,
    strengths: points(report.strengths),
    risks: points(report.risks),
    ideas,
    sectors: Object.entries(sectors)
      .map(([name, list]) => ({ name, symbols: list }))
      .sort((a, b) => b.symbols.length - a.symbols.length),
    covered: stocks.length,
    total: symbols.length
  };
}
