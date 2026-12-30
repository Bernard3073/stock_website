"use client";

import { useMemo, useState } from "react";
import { buildClaudePrompt } from "../lib/claude-prompt";
import { useI18n } from "../lib/i18n";
import { useSignals } from "./watchlist-signals";

const CLAUDE_URL = "https://claude.ai/new";

/** Copies the watchlist and this site's figures as a prompt, then opens claude.ai. */
export function CopyForClaude({ stocks }) {
  const { t, lang } = useI18n();
  const symbols = useMemo(() => stocks.map((stock) => stock.symbol).sort(), [stocks]);
  const [results] = useSignals(symbols);
  const [status, setStatus] = useState("idle"); // idle, copied or blocked
  const done = symbols.filter((symbol) => results[symbol]).length;
  const isReady = done === symbols.length;

  const prompt = useMemo(() => {
    if (!isReady) return "";
    return buildClaudePrompt(
      stocks.map((stock) => ({
        symbol: stock.symbol,
        name: results[stock.symbol].name || stock.shortName,
        price: stock.regularMarketPrice,
        estimate: results[stock.symbol].estimate,
        rating: results[stock.symbol].rating,
        combined: results[stock.symbol].combined
      })),
      lang
    );
  }, [isReady, stocks, results, lang]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setStatus("copied");
    } catch {
      setStatus("blocked");
      return;
    }
    window.open(CLAUDE_URL, "_blank", "noopener");
  }

  return (
    <section className="copy-claude">
      <div className="ideas-start">
        <p>{t("Have Claude review your watchlist and suggest other stocks, using your own claude.ai account.")}</p>
        <button type="button" className="ideas-run" onClick={copy} disabled={!isReady}>
          {isReady ? t("Copy for Claude") : t("Checking {done} of {total} stocks…", { done, total: symbols.length })}
        </button>
      </div>
      {status === "copied" && (
        <p className="copy-claude-status" role="status">
          {t("Copied. Paste it into the claude.ai tab and press Enter.")}{" "}
          <a href={CLAUDE_URL} target="_blank" rel="noopener noreferrer">{t("Open claude.ai")}</a>
        </p>
      )}
      {status === "blocked" && (
        <p className="copy-claude-status" role="alert">
          {t("Your browser blocked copying. Open the text below, copy it, and paste it into claude.ai.")}{" "}
          <a href={CLAUDE_URL} target="_blank" rel="noopener noreferrer">{t("Open claude.ai")}</a>
        </p>
      )}
      {isReady && (
        <details>
          <summary>{t("See what is copied")}</summary>
          <textarea readOnly value={prompt} rows={14} aria-label={t("Text for Claude")} onFocus={(e) => e.target.select()} />
        </details>
      )}
      <p className="factor-note">
        {t("The text has your watchlist symbols and this site’s figures, never your name, email or notes. Claude can be wrong. These are ideas to research, not personal advice.")}
      </p>
    </section>
  );
}
