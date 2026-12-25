import { access } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-dynamic";

// Um hash do Redis guarda tudo: { "<slug>": <visualizações> }
const VIEWS_KEY = "diagram-views";
const SLUG_PATTERN = /^[a-z0-9-]{1,120}$/;
const BOT_PATTERN = /bot|crawl|spider|slurp|preview|headless|lighthouse/i;

// Com "npm run dev", a contagem fica só na memória do seu computador:
// não precisa de Redis e zera quando o servidor reinicia.
const isDev = process.env.NODE_ENV === "development";
const devStore = globalThis as typeof globalThis & {
  devDiagramViews?: Map<string, number>;
};

function devRedis([name, , slug]: string[]) {
  const views = (devStore.devDiagramViews ??= new Map<string, number>());
  if (name === "HGETALL") {
    return [...views].flatMap(([key, count]) => [key, String(count)]);
  }
  if (name === "HINCRBY") views.set(slug, (views.get(slug) ?? 0) + 1);
  return views.get(slug) ?? null;
}

async function redis<T>(command: string[]): Promise<T | null> {
  if (isDev) return devRedis(command) as T | null;

  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token =
    process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(command),
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error(`Redis respondeu ${response.status}`);
    return (await response.json()).result as T;
  } catch (error) {
    console.error("Contador de visualizações:", error);
    return null;
  }
}

async function diagramExists(slug: string): Promise<boolean> {
  if (!SLUG_PATTERN.test(slug)) return false;
  try {
    await access(
      path.join(process.cwd(), "src/content/diagrams", `${slug}.yaml`)
    );
    return true;
  } catch {
    return false;
  }
}

// GET /api/views -> { "<slug>": 123, ... }
export async function GET() {
  const flat = await redis<string[]>(["HGETALL", VIEWS_KEY]);
  if (!flat) {
    return Response.json({}, { headers: { "Cache-Control": "no-store" } });
  }

  const views: Record<string, number> = {};
  for (let i = 0; i < flat.length; i += 2) {
    views[flat[i]] = Number(flat[i + 1]);
  }

  return Response.json(views, {
    headers: {
      "Cache-Control": isDev
        ? "no-store"
        : "public, s-maxage=60, stale-while-revalidate=300",
    },
  });
}

// POST /api/views { slug } -> soma 1 e devolve { views }
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const slug: unknown = body?.slug;
  if (typeof slug !== "string" || !(await diagramExists(slug))) {
    return Response.json({ error: "Unknown diagram" }, { status: 404 });
  }

  // Conta no site publicado e no "npm run dev" (em memória).
  // Previews e robôs apenas leem.
  const shouldCount =
    (isDev || process.env.VERCEL_ENV === "production") &&
    !BOT_PATTERN.test(request.headers.get("user-agent") ?? "");

  const result = await redis<string | number>(
    shouldCount
      ? ["HINCRBY", VIEWS_KEY, slug, "1"]
      : ["HGET", VIEWS_KEY, slug]
  );

  return Response.json({ views: result === null ? null : Number(result) });
}
