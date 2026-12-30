"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "../lib/i18n";

/** Search any stock or ETF and open its analysis. "/" focuses it. */
export function StockSearch({ onSelect }) {
  const { t } = useI18n();
  const [text, setText] = useState("");
  const [matches, setMatches] = useState([]);
  const [status, setStatus] = useState("idle"); // idle | loading | done
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    const query = text.trim();
    setMatches([]);
    setActiveIndex(0);
    if (!query) {
      setStatus("idle");
      return undefined;
    }

    setStatus("loading");
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?query=${encodeURIComponent(query)}`, {
          signal: controller.signal
        });
        const payload = await response.json();
        setMatches(response.ok ? payload.matches || [] : []);
        setStatus("done");
      } catch {
        if (!controller.signal.aborted) setStatus("done");
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [text]);

  useEffect(() => {
    function focusOnSlash(event) {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target.closest?.("input, textarea, select, [contenteditable]")) return;
      event.preventDefault();
      inputRef.current?.focus();
    }
    document.addEventListener("keydown", focusOnSlash);
    return () => document.removeEventListener("keydown", focusOnSlash);
  }, []);

  function choose(match) {
    if (!match) return;
    setText("");
    setIsOpen(false);
    inputRef.current?.blur();
    onSelect({ symbol: match.symbol, shortName: match.shortName });
  }

  function handleKeyDown(event) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (matches.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((i) => (i + step + matches.length) % matches.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(matches[activeIndex]);
    } else if (event.key === "Escape") {
      setIsOpen(false);
      inputRef.current?.blur();
    }
  }

  const showList = isOpen && status !== "idle";

  return (
    <div className="stock-search">
      <svg className="stock-search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-4-4" />
      </svg>
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label={t("Search stocks and ETFs")}
        aria-expanded={showList}
        aria-controls="stock-search-list"
        aria-activedescendant={showList && matches.length ? `stock-search-${activeIndex}` : undefined}
        aria-autocomplete="list"
        placeholder={t("Search stocks and ETFs")}
        autoComplete="off"
        spellCheck={false}
        maxLength={40}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setIsOpen(true);
        }}
        onFocus={() => setIsOpen(true)}
        onBlur={() => setIsOpen(false)}
        onKeyDown={handleKeyDown}
      />
      {showList && (
        <div className="stock-search-list" id="stock-search-list" role="listbox" aria-label={t("Search results")}>
          {matches.length === 0 ? (
            <p className="stock-search-empty">
              {status === "loading" ? t("Searching…") : t("No stocks found for “{query}”.", { query: text.trim() })}
            </p>
          ) : (
            matches.map((match, index) => (
              <div
                key={`${match.symbol}-${match.exchange}`}
                id={`stock-search-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                className="stock-search-option"
                onMouseEnter={() => setActiveIndex(index)}
                onMouseDown={(event) => {
                  event.preventDefault(); // keep focus until the choice is handled
                  choose(match);
                }}
              >
                <strong>{match.symbol}</strong>
                <span>{match.shortName}</span>
                <small>{match.exchange}</small>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
