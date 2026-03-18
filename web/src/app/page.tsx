"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { safeJsonParse, safeLocalStorageGet } from "@/lib/storage";

type StoredAuth = { token?: string };

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    const raw = safeLocalStorageGet("iot-auth");
    const auth = safeJsonParse<StoredAuth>(raw);
    router.replace(auth?.token ? "/dashboard" : "/login");
  }, [router]);

  return (
    <div className="grid min-h-screen place-items-center px-4">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] px-6 py-5 text-sm text-[var(--muted)] shadow-lg backdrop-blur">
        正在进入控制台…
      </div>
    </div>
  );
}
