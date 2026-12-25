"use client";

import { useEffect, useState } from "react";
import ViewCount from "./ViewCount";

// Conta no máximo uma visualização por diagrama, por navegador, por dia.
// Em desenvolvimento conta sempre, para facilitar os testes.
function alreadyCountedToday(storageKey: string, today: string) {
  if (process.env.NODE_ENV === "development") return false;
  try {
    return window.localStorage.getItem(storageKey) === today;
  } catch {
    return false;
  }
}

function markAsCounted(storageKey: string, today: string) {
  try {
    window.localStorage.setItem(storageKey, today);
  } catch {
    // Sem localStorage (navegação privada, por exemplo): segue sem marcar.
  }
}

export default function ViewTracker({ slug }: { slug: string }) {
  const [views, setViews] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const storageKey = `origami-viewed:${slug}`;
    const today = new Date().toISOString().slice(0, 10);

    async function load() {
      if (alreadyCountedToday(storageKey, today)) {
        const response = await fetch("/api/views");
        const all: Record<string, number> = await response.json();
        return all[slug] ?? null;
      }

      markAsCounted(storageKey, today);
      const response = await fetch("/api/views", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug }),
      });
      const data: { views?: number | null } = await response.json();
      return data.views ?? null;
    }

    load()
      .then((count) => {
        if (active) setViews(count);
      })
      .catch(() => {
        // O contador é opcional: se falhar, a página continua normal.
      });

    return () => {
      active = false;
    };
  }, [slug]);

  return (
    <div className="mb-6 min-h-6 text-sm">
      <ViewCount views={views} />
    </div>
  );
}
