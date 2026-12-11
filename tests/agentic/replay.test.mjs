// The replay router used by the browser check (tests/agentic/browser_replay.py): it must give
// back exactly the tool calls and answers of the recorded runs, in order, and nothing else.
// Run: node --test "tests/agentic/*.test.mjs"
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ReplayRouter } from "./replay_router.mjs";

const run = async folder => JSON.parse(await readFile(new URL(`../../docs/agentic-runs/2026-11-22/${folder}/run.json`, import.meta.url), "utf8")).turns[0];
const GUIDE = ["caution_check", "website_look_up_body", "website_list_contracts_near_limit", "website_check_answer"];
const HELPER = ["al_limite_guide", "website_get_request", "website_fill_request"];
const CHECKER = ["website_look_up_body", "website_check_answer"];

test("the replay router repeats the recorded run on Al límite, step by step", async () => {
  const router = await ReplayRouter.load();
  const turn = await run("qwen3-8b-site");
  const tools = turn.trace.filter(r => r.kind === "tool");
  const first = router.decide(GUIDE, turn.question, []);
  assert.deepEqual(first, { tool: "website_look_up_body", args: tools.find(r => r.tool === "website_look_up_body").args });
  assert.equal(router.decide(GUIDE, turn.question, ["{}"]).tool, "caution_check");
  assert.deepEqual(router.decide(GUIDE, turn.question, ["{}", "{}"]), { text: turn.answer });
  assert.equal(router.decide(CHECKER, "draft", []).tool, "website_check_answer");
  assert.equal(router.decide(CHECKER, "draft", ["{}"]).text, `FIX: ${turn.answer}`);
});

test("the replay router repeats the recorded run between the two sites, and invents no contract", async () => {
  const router = await ReplayRouter.load();
  const turn = await run("qwen3-8b-second-site");
  const call = name => turn.trace.find(r => r.kind === "tool" && r.tool === name);
  const ask = router.decide(HELPER, turn.question, []);
  assert.deepEqual(ask, { tool: "al_limite_guide", args: call("al_limite_guide").args });
  assert.deepEqual(router.decide(HELPER, turn.question, ["x"]), { tool: "website_fill_request", args: call("website_fill_request").args });
  assert.deepEqual(router.decide(HELPER, turn.question, ["x", "y"]), { text: turn.answer });
  // Al límite's guide inside the second site's page gets the request as its user message.
  assert.equal(router.decide(GUIDE, ask.args.request, []).tool, "website_look_up_body");
  assert.equal(router.decide(GUIDE, ask.args.request, ["x"]).tool, "website_list_contracts_near_limit");
  // Its answer lists only what the tool returned in the page.
  const listed = { status: "succeeded", result: { body: { name: "Body" }, contracts: [{ awarded: "2025-12-23", amount_eur: 14445, file_no: "A-1", official_record: "https://contrataciondelestado.es/x" }] } };
  const text = router.decide(GUIDE, ask.args.request, ["x", JSON.stringify(listed)]).text;
  assert.match(text, /1 newest contracts just under the limit of Body/);
  assert.match(text, /A-1/);
  assert.match(text, /not proof/);
  assert.equal((text.match(/File No/g) || []).length, 1);
});

test("the replay router speaks the chat-completions stream the runtime reads", async () => {
  const router = await ReplayRouter.load();
  const port = await router.listen(0);
  try {
    const models = await (await fetch(`http://127.0.0.1:${port}/v1/models`)).json();
    assert.deepEqual(models.data.map(m => m.id), [ReplayRouter.MODEL]);
    const turn = await run("qwen3-8b-site");
    const response = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: "replay", stream: true, messages: [{ role: "system", content: "s" }, { role: "user", content: turn.question }], tools: GUIDE.map(name => ({ type: "function", function: { name } })) }),
    });
    assert.equal(response.headers.get("access-control-allow-origin"), "*");
    const events = (await response.text()).split("\n\n").filter(Boolean);
    assert.equal(events.at(-1), "data: [DONE]");
    const chunk = JSON.parse(events[0].slice(6));
    assert.equal(chunk.choices[0].delta.tool_calls[0].function.name, "website_look_up_body");
    assert.equal(chunk.choices[0].finish_reason, "tool_calls");
  } finally {
    await router.close();
  }
});
