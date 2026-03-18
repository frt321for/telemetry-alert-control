import { cx } from "./cx";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cx(
        "animate-pulse rounded-xl bg-[color-mix(in_srgb,var(--fg)_8%,transparent)]",
        className,
      )}
    />
  );
}

