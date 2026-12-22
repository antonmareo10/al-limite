// Vercel function: an optional publisher-funded router for this site's own chat
// (spec section 4, "Default inference"; runtime: llm_router.publisher_funded).
//
// OFF unless the project has the environment variable OTARI_API_KEY and the manifest names
// this URL as llm_router.base_url with publisher_funded: true. With it on, a visitor without
// a key can run the agents and the site pays, within the limits below; a visitor with a key
// uses the byok_router and never touches this function.
//
// It is a narrow door, not a general proxy: only this site's pages, only one model, short
// answers, and a daily budget. The key stays on the server.
//
// Once the page's own request is accepted, every "no" (a limit reached, a conversation too
// long, the provider out of credit or down) is an answer, not an error: status 200 and a
// chat reply that asks for the visitor's key. The challenge's FAQ (17 December 2026) says a
// site may do exactly this when its free allowance runs out, and its conformance check
// counts a 402, 408, 429 or 5xx from the page's router as a site that did not answer.
// Requests that are not the page's own (another origin, not POST, not a chat) still get
// a plain-text refusal with its status.
const UPSTREAM = (process.env.LLM_UPSTREAM || "https://api.otari.ai/api/v1").replace(/\/$/, "");
const MODEL = process.env.LLM_MODEL || "alibaba/qwen3.8-flash";
const MAX_TOKENS = Number(process.env.LLM_MAX_TOKENS || 900);
const PER_DAY = Number(process.env.LLM_CALLS_PER_DAY || 1500);       // all visitors together
const PER_VISITOR_HOUR = Number(process.env.LLM_CALLS_PER_VISITOR_HOUR || 200); // one question is 4 to 10 calls; judges may share one address
const MAX_BODY = 300_000;

// Kept in memory: enough to stop a loop or a careless script on a warm instance. The real
// ceiling is the spending limit set on the key itself.
const counts = { day: "", total: 0, visitors: new Map() };

function refuse(res, status, text) {
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  return res.status(status).send(text);
}

// A chat reply from the router itself, in the shape the runtime reads: a stream when the
// request asked for one, as the page always does, a JSON completion otherwise. No model
// name, so the trace never takes it for a model's answer.
function say(res, body, text) {
  res.statusCode = 200;
  res.setHeader("Cache-Control", "no-store");
  if (body && body.stream === false) {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ object: "chat.completion", choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: "stop" }] }));
  }
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  const chunk = (delta, finish) => `data: ${JSON.stringify({ object: "chat.completion.chunk", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
  res.write(chunk({ role: "assistant", content: text }, null));
  res.write(chunk({}, "stop"));
  return res.end("data: [DONE]\n\n");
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
  if (JSON.stringify(body).length > MAX_BODY) return say(res, body, "The conversation is too long for the site's free demo. Start a new chat, or add your own key in AI model settings.");

  const visitor = String(req.headers["x-forwarded-for"] || "unknown").split(",")[0].trim();
  const no = allowed(Date.now(), visitor);
  if (no) return say(res, body, no);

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
    return say(res, body, "The site's demo model did not answer. Try again, or add your own key in AI model settings.");
  }
  if (!reply.ok) {
    // The provider's own message can name the account: the visitor gets ours.
    const text = await reply.text().catch(() => "");
    console.error("LLM upstream", reply.status, text.slice(0, 300));
    return say(res, body, "The site's demo model is not available right now. Add your own key in AI model settings, or watch the recorded runs.");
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
