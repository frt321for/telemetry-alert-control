"use client";

import React, { createContext, useCallback, useContext, useMemo, useState } from "react";

type ToastVariant = "info" | "success" | "warning" | "danger";

export type ToastInput = {
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
};

type Toast = ToastInput & { id: string; createdAt: number };

type ToastContextValue = {
  toast: (input: ToastInput) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

function variantStyles(variant: ToastVariant) {
  switch (variant) {
    case "success":
      return {
        dot: "bg-[var(--success)]",
        border: "border-[color-mix(in_srgb,var(--success)_30%,transparent)]",
      };
    case "warning":
      return {
        dot: "bg-[var(--warning)]",
        border: "border-[color-mix(in_srgb,var(--warning)_30%,transparent)]",
      };
    case "danger":
      return {
        dot: "bg-[var(--danger)]",
        border: "border-[color-mix(in_srgb,var(--danger)_30%,transparent)]",
      };
    default:
      return {
        dot: "bg-[var(--accent-2)]",
        border: "border-[color-mix(in_srgb,var(--accent-2)_30%,transparent)]",
      };
  }
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toast = useCallback((input: ToastInput) => {
    const id = `${Date.now()}_${Math.random().toString(16).slice(2)}`;
    const t: Toast = {
      id,
      createdAt: Date.now(),
      variant: input.variant ?? "info",
      durationMs: input.durationMs ?? 2800,
      title: input.title,
      description: input.description,
    };

    setToasts((prev) => [t, ...prev].slice(0, 4));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((x) => x.id !== id));
    }, t.durationMs);
  }, []);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed right-4 top-4 z-50 flex w-[min(420px,calc(100vw-2rem))] flex-col gap-2">
        {toasts.map((t) => {
          const styles = variantStyles(t.variant ?? "info");
          return (
            <div
              key={t.id}
              className={`pointer-events-auto overflow-hidden rounded-2xl border bg-[var(--card)] shadow-lg backdrop-blur ${styles.border}`}
            >
              <div className="flex gap-3 p-4">
                <span className={`mt-1 size-2.5 shrink-0 rounded-full ${styles.dot}`} />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[var(--fg)]">{t.title}</div>
                  {t.description ? (
                    <div className="mt-0.5 text-sm text-[var(--muted)]">{t.description}</div>
                  ) : null}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}

