// Vercel function: an optional publisher-funded router for this site's own chat
// (spec section 4, "Default inference"; runtime: llm_router.publisher_funded).
//
// OFF unless the project has the environment variable OTARI_API_KEY and the manifest names
// this URL as llm_router.base_url with publisher_funded: true. With it on, a visitor without
// a key can run the agents and the site pays, within the limits below; a visitor with a key
// uses the byok_router and never touches this function.
//
// It is a narrow door, not a general proxy: only this site's pages, only one model, short
// answers, and a daily budget. The key stays on the server. Refusals are plain text, which
// the runtime shows to the visitor as they are.
const UPSTREAM = (process.env.LLM_UPSTREAM || "https://api.otari.ai/api/v1").replace(/\/$/, "");
const MODEL = process.env.LLM_MODEL || "alibaba/qwen3.8-flash";
const MAX_TOKENS = Number(process.env.LLM_MAX_TOKENS || 900);
const PER_DAY = Number(process.env.LLM_CALLS_PER_DAY || 1500);       // all visitors together
const PER_VISITOR_HOUR = Number(process.env.LLM_CALLS_PER_VISITOR_HOUR || 60); // one question is 4 to 10 calls
const MAX_BODY = 300_000;

// Kept in memory: enough to stop a loop or a careless script on a warm instance. The real
// ceiling is the spending limit set on the key itself.
const counts = { day: "", total: 0, visitors: new Map() };

function refuse(res, status, text) {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  return res.status(status).send(text);
}

export function allowed(now, visitor) {
  const day = new Date(now).toISOString().slice(0, 10);
  if (counts.day !== day) { counts.day = day; counts.total = 0; counts.visitors.clear(); }
  if (counts.total >= PER_DAY) return "This site's free demo has reached today's limit. Add your own key in AI model settings, or watch the recorded runs.";
  const hour = Math.floor(now / 3_600_000);
  const v = counts.visitors.get(visitor);
  const mine = v && v.hour === hour ? v : { hour, n: 0 };
  if (mine.n >= PER_VISITOR_HOUR) return "You have reached this hour's limit of the site's free demo. Add your own key in AI model settings, or try again later.";
  mine.n += 1;
  counts.visitors.set(visitor, mine);
  counts.total += 1;
  return null;
}

export function reset() { counts.day = ""; counts.total = 0; counts.visitors.clear(); }

export default async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return refuse(res, 405, "Use POST."); }
  const key = process.env.OTARI_API_KEY;
  if (!key) return refuse(res, 503, "This site does not offer a free demo model. Add your own key in AI model settings, or watch the recorded runs.");

  // Only this site's own pages: a browser sends Origin on a POST, and it must be this host.
  const host = req.headers.host;
  let origin = null;
  try { origin = new URL(req.headers.origin || "").host; } catch {}
  if (!origin || origin !== host) return refuse(res, 403, "This router serves only this site's own chat.");

  let body;
  try { body = typeof req.body === "string" ? JSON.parse(req.body) : req.body; } catch { return refuse(res, 400, "The request is not JSON."); }
  if (!body || !Array.isArray(body.messages) || !body.messages.length) return refuse(res, 400, "The request has no messages.");
  if (JSON.stringify(body).length > MAX_BODY) return refuse(res, 413, "The conversation is too long for the site's free demo. Start a new chat.");

  const visitor = String(req.headers["x-forwarded-for"] || "unknown").split(",")[0].trim();
  const no = allowed(Date.now(), visitor);
  if (no) return refuse(res, 429, no);

  // One model and short answers; everything else the runtime sent goes through.
  const out = { ...body, model: MODEL, max_tokens: Math.min(Number(body.max_tokens) || MAX_TOKENS, MAX_TOKENS) };
  let reply;
  try {
    reply = await fetch(`${UPSTREAM}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify(out),
    });
  } catch {
    return refuse(res, 502, "The site's demo model did not answer. Try again, or add your own key in AI model settings.");
  }
  if (!reply.ok) {
    // The provider's own message can name the account: the visitor gets ours.
    const text = await reply.text().catch(() => "");
    console.error("LLM upstream", reply.status, text.slice(0, 300));
    return refuse(res, reply.status === 429 ? 429 : 502, "The site's demo model is not available right now. Add your own key in AI model settings, or watch the recorded runs.");
  }
  // The runtime reads the answer as a stream: pass it on as it comes.
  res.statusCode = 200;
  res.setHeader("Content-Type", reply.headers.get("Content-Type") || "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  const reader = reply.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(value);
    }
  } finally {
    res.end();
  }
}
