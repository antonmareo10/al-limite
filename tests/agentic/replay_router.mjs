// A model stand-in for browser checks: it replays the tool calls and the final answers of two
// runs recorded with a real model (docs/agentic-runs/2026-11-22), so the real page, the real
// runtime, the consent card, the bridge to Al límite and the code check can be exercised in a
// browser with no model and no key. It decides nothing by itself and it is not a model: what
// it shows is a replay, and anything made with it must say so.
//
//   node tests/agentic/replay_router.mjs [--port 8793]
//
// Then point the page's model settings at http://127.0.0.1:<port>/v1, model "replay"
// (tests/agentic/browser_replay.py does it).
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import http from "node:http";

const RUNS = new URL("../../docs/agentic-runs/2026-11-22/", import.meta.url);

/** One recorded turn: its question, its final answer and its tool calls in order. */
async function recorded(folder) {
  const run = JSON.parse(await readFile(new URL(`${folder}/run.json`, RUNS), "utf8"));
  const turn = run.turns[0];
  const call = name => {
    const row = turn.trace.find(r => r.kind === "tool" && r.tool === name);
    if (!row) throw new Error(`${folder}: no recorded call to ${name}`);
    return { tool: name, args: row.args };
  };
  return { question: turn.question, answer: turn.answer, call };
}

export class ReplayRouter {
  static MODEL = "replay";

  constructor(site, second) {
    this.site = site;
    this.second = second;
    this.calls = 0;
    this.log = [];
    this.server = null;
  }

  static async load() {
    return new ReplayRouter(await recorded("qwen3-8b-site"), await recorded("qwen3-8b-second-site"));
  }

  /**
   * The next recorded step for the agent that sent this request.
   *
   * :param names: The tools the request offers, which tell the agents apart.
   * :param user: The last user message.
   * :param results: The tool results after it, as texts.
   * :return: {tool, args} or {text}.
   */
  decide(names, user, results) {
    const step = results.length;
    if (names.includes("website_fill_request")) {
      // The second site's agent: ask Al límite, fill in the request, answer.
      return [this.second.call("al_limite_guide"), this.second.call("website_fill_request"), { text: this.second.answer }][step] || { text: this.second.answer };
    }
    if (names.includes("caution_check")) {
      if (user.trim() === this.second.call("al_limite_guide").args.request) {
        // Al límite's guide, running inside the second site's page.
        return [this.second.call("website_look_up_body"), this.second.call("website_list_contracts_near_limit"), { text: ReplayRouter.contractList(results[1]) }][step]
          || { text: ReplayRouter.contractList(results[results.length - 1]) };
      }
      // Al límite's guide on its own page: read, hand the draft to caution_check, answer.
      return [this.site.call("website_look_up_body"), this.site.call("caution_check"), { text: this.site.answer }][step] || { text: this.site.answer };
    }
    // caution_check: run the code check on the draft, then return the corrected text.
    return [this.site.call("website_check_answer"), { text: `FIX: ${this.site.answer}` }][step] || { text: `FIX: ${this.site.answer}` };
  }

  /** The partner's answer, written from what list_contracts_near_limit returned in this page. */
  static contractList(content) {
    let receipt = null;
    try { receipt = JSON.parse(content); } catch { return String(content || ""); }
    const result = receipt?.result || receipt || {};
    const rows = (result.contracts || []).map((c, i) => `${i + 1}. **Date:** ${c.awarded}, **Amount:** €${c.amount_eur}, **File No:** ${c.file_no}, [official record](${c.official_record})`);
    return `Here are the ${rows.length} newest contracts just under the limit of ${result.body?.name || "the body"}:\n\n${rows.join("\n")}\n\nBeing near the limit is a reason to look at the files, not proof of anything.`;
  }

  chat(body) {
    const parsed = JSON.parse(body);
    const messages = Array.isArray(parsed.messages) ? parsed.messages : [];
    const names = (parsed.tools || []).map(t => String(t.function?.name));
    const lastUser = messages.map(m => m.role).lastIndexOf("user");
    const user = lastUser < 0 ? "" : String(messages[lastUser].content);
    const results = messages.slice(lastUser + 1).filter(m => m.role === "tool").map(m => String(m.content));
    const reply = this.decide(names, user, results);
    this.log.push({ tools: names.length, step: results.length, reply: reply.tool || "text" });
    this.calls += 1;
    const delta = reply.tool
      ? { role: "assistant", tool_calls: [{ index: 0, id: `call_replay_${this.calls}`, type: "function", function: { name: reply.tool, arguments: JSON.stringify(reply.args) } }] }
      : { role: "assistant", content: reply.text };
    const chunk = { id: "chatcmpl-replay", object: "chat.completion.chunk", model: parsed.model, choices: [{ index: 0, delta, finish_reason: reply.tool ? "tool_calls" : "stop" }] };
    const usage = { id: "chatcmpl-replay", object: "chat.completion.chunk", model: parsed.model, choices: [], usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 } };
    return `data: ${JSON.stringify(chunk)}\n\ndata: ${JSON.stringify(usage)}\n\ndata: [DONE]\n\n`;
  }

  async handle(request, response) {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const path = new URL(request.url, "http://127.0.0.1").pathname;
    let status = 404, type = "text/plain", body = "Not found";
    try {
      if (request.method === "OPTIONS") [status, body] = [204, ""];
      else if (request.method === "GET" && path === "/v1/models") [status, type, body] = [200, "application/json", JSON.stringify({ object: "list", data: [{ id: ReplayRouter.MODEL, object: "model" }] })];
      else if (request.method === "POST" && path === "/v1/chat/completions") [status, type, body] = [200, "text/event-stream", this.chat(Buffer.concat(chunks).toString("utf8"))];
    } catch (error) {
      [status, type, body] = [500, "text/plain", String(error.message || error)];
    }
    response.writeHead(status, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "authorization, content-type",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Cache-Control": "no-store",
      "Content-Type": type,
    });
    response.end(body);
  }

  async listen(port) {
    this.server = http.createServer(this.handle.bind(this));
    this.server.listen(port, "127.0.0.1");
    await once(this.server, "listening");
    return this.server.address().port;
  }

  async close() {
    if (!this.server) return;
    const closed = once(this.server, "close");
    this.server.close();
    this.server.closeAllConnections();
    await closed;
    this.server = null;
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  const at = process.argv.indexOf("--port");
  const router = await ReplayRouter.load();
  const port = await router.listen(at > 0 ? Number(process.argv[at + 1]) : 8793);
  console.log(`Replay router on http://127.0.0.1:${port}/v1 (model "${ReplayRouter.MODEL}"). Not a model: it replays recorded runs. Ctrl+C stops it.`);
}
