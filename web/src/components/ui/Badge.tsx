import { cx } from "./cx";

type Variant = "default" | "success" | "warning" | "danger" | "muted";

export function Badge({
  children,
  variant = "default",
}: {
  children: React.ReactNode;
  variant?: Variant;
}) {
  const styles =
    variant === "success"
      ? "border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[color-mix(in_srgb,var(--success)_12%,transparent)] text-[color-mix(in_srgb,var(--fg)_92%,transparent)]"
      : variant === "warning"
        ? "border-[color-mix(in_srgb,var(--warning)_30%,transparent)] bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] text-[color-mix(in_srgb,var(--fg)_92%,transparent)]"
        : variant === "danger"
          ? "border-[color-mix(in_srgb,var(--danger)_35%,transparent)] bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[color-mix(in_srgb,var(--fg)_92%,transparent)]"
          : variant === "muted"
            ? "border-[var(--border)] bg-[color-mix(in_srgb,var(--fg)_5%,transparent)] text-[var(--muted)]"
            : "border-[color-mix(in_srgb,var(--accent)_30%,transparent)] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-[color-mix(in_srgb,var(--fg)_92%,transparent)]";

  return (
    <span
      className={cx(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold",
        styles,
      )}
    >
      {children}
    </span>
  );
}

