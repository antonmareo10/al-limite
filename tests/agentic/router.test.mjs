// The optional publisher-funded router (site/api/llm/chat/completions.js): off without a key,
// and a narrow door with one. No network: the provider is a stub.
import assert from "node:assert/strict";
import test from "node:test";
import { LlmClient } from "../../site/runtime/llm.js";

process.env.LLM_CALLS_PER_VISITOR_HOUR = "3";
const { default: handler, reset } = await import("../../site/api/llm/chat/completions.js");

function call({ method = "POST", origin = "https://allimite.test", body = { model: "anything/else", max_tokens: 50000, stream: true, messages: [{ role: "user", content: "hi" }] }, ip = "1.2.3.4" } = {}) {
  const res = {
    statusCode: 0, headers: {}, chunks: [],
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    status(c) { this.statusCode = c; return this; },
    send(t) { this.chunks.push(Buffer.from(String(t))); this.ended = true; return this; },
    write(c) { this.chunks.push(Buffer.from(c)); },
    end(c) { if (c !== undefined) this.chunks.push(Buffer.from(c)); this.ended = true; },
    get text() { return Buffer.concat(this.chunks).toString("utf8"); },
  };
  const headers = { host: "allimite.test", "x-forwarded-for": ip, ...(origin ? { origin } : {}) };
  return handler({ method, headers, body }, res).then(() => res);
}

// Every "no" after the page's own request is accepted is a 200 chat reply, read by the
// runtime's own stream parser as the assistant's answer, with no model name.
async function saysInChat(res, pattern) {
  assert.equal(res.statusCode, 200);
  assert.match(res.headers["content-type"], /event-stream/);
  const read = await LlmClient.prototype._readSse.call({}, new Response(res.text), null, null, null);
  assert.match(read.content, pattern);
  assert.equal(read.finishReason, "stop");
  assert.equal(read.toolCalls.length, 0);
  assert.equal(read.model, null);
}

test("without a key on the server the router is off, and says what the visitor can do", async () => {
  delete process.env.OTARI_API_KEY;
  const res = await call();
  assert.equal(res.statusCode, 503);
  assert.match(res.headers["content-type"], /^text\/plain/);
  assert.match(res.text, /Add your own key/);
});

test("with a key: this site's pages only, one model, short answers, the stream passed on, a limit per visitor, and every no said in the chat", async () => {
  process.env.OTARI_API_KEY = "test-key";
  reset();
  const sent = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    sent.push({ url: String(url), auth: init.headers.Authorization, body: JSON.parse(init.body) });
    return new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n', { status: 200, headers: { "Content-Type": "text/event-stream" } });
  };
  try {
    assert.equal((await call({ origin: "https://elsewhere.test" })).statusCode, 403);
    assert.equal((await call({ origin: null })).statusCode, 403);
    assert.equal((await call({ method: "GET" })).statusCode, 405);
    assert.equal((await call({ body: { messages: [] } })).statusCode, 400);
    assert.equal(sent.length, 0, "nothing reached the provider");

    const ok = await call();
    assert.equal(ok.statusCode, 200);
    assert.match(ok.headers["content-type"], /event-stream/);
    assert.match(ok.text, /\[DONE\]/);
    assert.equal(sent[0].url, "https://api.otari.ai/api/v1/chat/completions");
    assert.equal(sent[0].auth, "Bearer test-key");
    assert.equal(sent[0].body.model, "alibaba/qwen3.8-flash");
    assert.equal(sent[0].body.max_tokens, 900);
    assert.equal(sent[0].body.stream, true);
    assert.ok(!ok.text.includes("test-key"));

    await call(); await call();
    const fourth = await call();
    assert.equal(sent.length, 3, "the call over the limit never reached the provider");
    await saysInChat(fourth, /this hour's limit/);
    assert.equal((await call({ ip: "5.6.7.8" })).statusCode, 200, "another visitor is not affected");

    // Out of credit: the provider's error text never reaches the visitor, and the page still gets a 200.
    globalThis.fetch = async () => new Response('{"error":"account acme-123 has no credit"}', { status: 402 });
    const down = await call({ ip: "9.9.9.9" });
    await saysInChat(down, /Add your own key/);
    assert.ok(!down.text.includes("acme-123"));

    // The provider does not answer at all.
    globalThis.fetch = async () => { throw new TypeError("fetch failed"); };
    await saysInChat(await call({ ip: "9.9.9.8" }), /did not answer/);

    // A conversation too long for the free demo.
    const long = { stream: true, messages: [{ role: "user", content: "x".repeat(300_001) }] };
    await saysInChat(await call({ ip: "9.9.9.7", body: long }), /too long/);

    // A request that asked for no stream gets a JSON completion.
    const plain = await call({ ip: "9.9.9.6", body: { stream: false, messages: [{ role: "user", content: "hi" }] } });
    assert.equal(plain.statusCode, 200);
    assert.match(JSON.parse(plain.text).choices[0].message.content, /did not answer/);
  } finally {
    globalThis.fetch = real;
    delete process.env.OTARI_API_KEY;
  }
});

test("each published manifest points at its own router only when switched on, and that router is the same file", async () => {
  const { readFile } = await import("node:fs/promises");
  const router = await readFile(new URL("../../site/api/llm/chat/completions.js", import.meta.url));
  for (const dir of ["site", "companion/pide-el-expediente"]) {
    const manifest = JSON.parse(await readFile(new URL(`../../${dir}/agent-manifest.json`, import.meta.url), "utf8"));
    if (manifest.llm_router.publisher_funded === true) {
      assert.match(manifest.llm_router.base_url, /^https:\/\/[^/]+\/api\/llm$/, dir);
      assert.notEqual(manifest.llm_router.byok_router, manifest.llm_router.base_url, dir);
      const own = await readFile(new URL(`../../${dir}/api/llm/chat/completions.js`, import.meta.url));
      assert.ok(own.equals(router), `${dir} serves a different router`);
    } else {
      assert.ok(!manifest.llm_router.base_url.includes("/api/llm"), dir);
    }
  }
});
