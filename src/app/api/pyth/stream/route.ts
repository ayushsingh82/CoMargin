import { TOKENS } from "@/lib/tokens";

const HERMES_URL = process.env.PYTH_HERMES_URL ?? "https://hermes.pyth.network";
const KNOWN_IDS = new Set(TOKENS.flatMap((token) => (token.pythId ? [token.pythId] : [])));

export async function GET(request: Request) {
  const apiKey = process.env.PYTH_API_KEY;
  if (!apiKey) {
    return Response.json(
      { error: "PYTH_API_KEY is not set, so the terminal uses its fallback price feed." },
      { status: 503 },
    );
  }

  const ids = new URL(request.url).searchParams
    .getAll("ids")
    .map((id) => id.replace(/^0x/, "").toLowerCase())
    .filter((id) => KNOWN_IDS.has(id));
  if (ids.length === 0) {
    return Response.json({ error: "No known Pyth price feed ids were requested." }, { status: 400 });
  }

  const query = ids.map((id) => `ids[]=${id}`).join("&");
  let upstream: Response;
  try {
    upstream = await fetch(`${HERMES_URL}/v2/updates/price/stream?${query}&parsed=true&encoding=hex`, {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: "text/event-stream" },
      signal: request.signal,
      cache: "no-store",
    });
  } catch {
    return Response.json({ error: "Could not reach Pyth Hermes." }, { status: 502 });
  }

  if (!upstream.ok || !upstream.body) {
    return Response.json(
      { error: `Pyth Hermes answered with status ${upstream.status}.` },
      { status: upstream.status === 401 || upstream.status === 403 ? 502 : 503 },
    );
  }

  return new Response(upstream.body, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
