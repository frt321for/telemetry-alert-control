import Link from "next/link";

import { Card } from "./Card";

export function EmptyState({
  title,
  description,
  actionHref,
  actionLabel,
}: {
  title: string;
  description?: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <Card className="p-6">
      <div className="flex items-start gap-4">
        <div className="grid size-11 place-items-center rounded-2xl bg-[color-mix(in_srgb,var(--accent-2)_16%,transparent)]">
          <svg viewBox="0 0 24 24" fill="none" className="size-5">
            <path
              d="M12 2 2 7v10l10 5 10-5V7L12 2Z"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            <path d="M2 7l10 5 10-5" stroke="currentColor" strokeWidth="1.7" />
          </svg>
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-[var(--fg)]">{title}</div>
          {description ? <div className="mt-1 text-sm text-[var(--muted)]">{description}</div> : null}
          {actionHref && actionLabel ? (
            <div className="mt-4">
              <Link
                href={actionHref}
                className="inline-flex h-10 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--card)] px-4 text-sm font-semibold text-[var(--fg)] shadow-sm transition hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                {actionLabel}
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

