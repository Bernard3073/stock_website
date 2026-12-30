import Anthropic from "@anthropic-ai/sdk";
import { getServerSession } from "next-auth/next";
import { authOptions } from "../../lib/auth-options";
import { claimAiRun, getPortfolioReport, getWatchlist, releaseAiRun, savePortfolioReport } from "../../lib/db";
import { normalizeLang } from "../../lib/lang";
import { cleanSymbols, createPortfolioReport } from "../../lib/portfolio-ideas";

export const config = { maxDuration: 300 };

// Every run is billed to the site owner, and anyone can create an account.
const RUNS_PER_USER = 3;
const RUNS_PER_SITE = Number(process.env.AI_RUNS_PER_DAY) || 20;

export default async function handler(request, response) {
  if (request.method !== "GET" && request.method !== "POST") {
    response.setHeader("Allow", "GET, POST");
    return response.status(405).json({ message: "Method not allowed" });
  }
  response.setHeader("Cache-Control", "private, no-store");
  const session = await getServerSession(request, response, authOptions);
  const userId = session?.user?.id;
  if (!userId) return response.status(401).json({ message: "Sign in to use AI ideas." });

  // Off unless asked for, because it costs money; "Copy for Claude" works without it.
  const enabled = process.env.AI_IDEAS === "on" && Boolean(process.env.ANTHROPIC_API_KEY);
  const lang = normalizeLang(request.query.lang);
  let runId = null;
  try {
    const symbols = cleanSymbols((await getWatchlist(userId)).map((item) => item.symbol));
    if (request.method === "GET") {
      const saved = await getPortfolioReport(userId, lang);
      const outdated = Boolean(saved) && saved.symbols !== symbols.join(",");
      return response.status(200).json({
        enabled,
        report: saved?.report || null,
        createdAt: saved?.createdAt || null,
        outdated
      });
    }

    if (!enabled) return response.status(503).json({ message: "AI ideas are not set up on this site yet." });
    if (symbols.length === 0) return response.status(400).json({ message: "Add stocks to your watchlist first." });

    runId = await claimAiRun(userId, RUNS_PER_USER, RUNS_PER_SITE);
    if (!runId) {
      return response.status(429).json({ message: "The daily limit for AI ideas is used up. Try again tomorrow." });
    }
    const report = await createPortfolioReport(symbols, lang);
    const createdAt = await savePortfolioReport(userId, lang, symbols.join(","), report);
    return response.status(200).json({ enabled, report, createdAt, outdated: false });
  } catch (error) {
    console.error("AI ideas failed:", error instanceof Error ? error.message : error);
    // Claude turned the request away, so nothing was spent.
    if (runId && error instanceof Anthropic.APIError && error.status >= 400) {
      await releaseAiRun(runId).catch(() => {});
    }
    return response.status(502).json({ message: "The AI analysis did not work this time. Try again in a moment." });
  }
}
