"use client";

import { useTheme } from "./ThemeProvider";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm text-[var(--fg)] shadow-sm backdrop-blur transition hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      aria-label="切换主题"
      title="切换主题"
    >
      <span className="inline-flex size-5 items-center justify-center">
        {theme === "dark" ? (
          <svg viewBox="0 0 24 24" fill="none" className="size-4">
            <path
              d="M21 14.5A7.5 7.5 0 0 1 9.5 3a6.9 6.9 0 0 0 2.6 13.8A7.4 7.4 0 0 0 21 14.5Z"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" fill="none" className="size-4">
            <path
              d="M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12Z"
              stroke="currentColor"
              strokeWidth="1.7"
            />
            <path
              d="M12 2v2M12 20v2M4 12H2M22 12h-2M5 5l1.4 1.4M17.6 17.6 19 19M19 5l-1.4 1.4M6.4 17.6 5 19"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          </svg>
        )}
      </span>
      <span className="hidden sm:inline">{theme === "dark" ? "暗色" : "浅色"}</span>
    </button>
  );
}

