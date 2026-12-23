// The second site (companion/pide-el-expediente): its page operations, its network, and the
// runtime copies of both sites. Run: node --test "tests/agentic/*.test.mjs"
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { installFakeBrowser } from "./support/fake_browser.mjs";

installFakeBrowser({ lang: "en" });
const { ActionRegistry } = await import("../../site/runtime/actions.js");
const { AgentNetwork, validateNetwork } = await import("../../site/runtime/kernel.js");
const { Engine } = await import("../../site/runtime/engine.js");
const { MockRouter } = await import("./support/mock_router.mjs");
const { ExampleWeb } = await import("./support/example_web.mjs");
const { App, composeDraft, PARTNER } = await import("../../companion/pide-el-expediente/request.js");
const { registerActions } = await import("../../companion/pide-el-expediente/site-actions.js");

const REPO = fileURLToPath(new URL("../../", import.meta.url));
const DIR = new URL("../../companion/pide-el-expediente/", import.meta.url);
const json = async name => JSON.parse(await readFile(new URL(name, DIR), "utf8"));
const SHARED = ["get_filing_guide", "draft_request"];
const CONTRACT = { file_no: "2025058789", awarded: "2025-12-23", amount_eur: 14445, official_record: "https://contrataciondelestado.es/wps/poc?uri=deeplink:detalle_licitacion&idEvl=abc" };

test("fill_request writes the letter from Al límite's facts and refuses bad input without changing anything", async () => {
  const r = new ActionRegistry();
  const scope = { base: "https://pide-el-expediente.vercel.app", network: "pide_el_expediente" };
  registerActions({ register: r.register.bind(r, scope) });
  const names = r.catalog(scope).map(e => [e.name, e.effect]);
  assert.deepEqual(names, [["get_request", "read"], ["fill_request", "write"]]);
  // The manifest also lists the two reads only the bridge shares; the page registers neither.
  assert.deepEqual((await json("agent-manifest.json")).actions.agentTools, [...names.map(n => n[0]), ...SHARED]);
  const ok = App.page.fill({
    body: "  Junta de Gobierno del Ayuntamiento de Ourense ",
    files: [{ file_no: "2025058789", awarded: "2025-12-23", amount_eur: 14445, official_record: "https://contrataciondelestado.es/wps/poc?uri=deeplink:detalle_licitacion&idEvl=abc" }],
    items: ["necesidad", "factura"],
  });
  assert.equal(ok.ok, true);
  assert.match(ok.draft, /^A la atención de: Junta de Gobierno del Ayuntamiento de Ourense$/m);
  assert.match(ok.draft, /El informe que motiva la necesidad del contrato y la factura de cada uno/);
  assert.match(ok.draft, /- expediente 2025058789, adjudicado el 23\/12\/2025, por 14\.445,00 € sin impuestos/);
  assert.match(ok.draft, /Ley 19\/2013, de 9 de diciembre/);
  assert.match(ok.draft, /\[Nombre y apellidos\]/);
  const before = App.page.getState();
  for (const bad of [
    { body: " " },
    { body: "X", files: [{ file_no: "" }] },
    { body: "X", files: [{ file_no: "1", official_record: "https://evil.example/x" }] },
    { body: "X", files: [{ file_no: "1", awarded: "23/12/2025" }] },
    { body: "X", items: ["todo"] },
  ]) {
    assert.equal(App.page.fill(bad).ok, false, JSON.stringify(bad));
  }
  assert.deepEqual(App.page.getState(), before);
  assert.equal(before.files.length, 1);
  assert.ok(before.how_to_file.some(f => f.includes("article 20.1")));
});

test("the letter never contains personal details: only placeholders for the visitor", () => {
  const text = composeDraft({ body: "Ayuntamiento de X", files: [], items: [] });
  assert.match(text, /El expediente completo de cada uno de estos contratos menores\./);
  assert.ok(!/@|\d{8}[A-Z]/.test(text));
});

test("the bridge shares two reads with every site, and never the page's own actions", async () => {
  const bridge = await json("bridge/agent-manifest.json");
  assert.equal(bridge.actions.module, "./bridge-actions.js");
  const { registerActions: registerBridge } = await import("../../companion/pide-el-expediente/bridge/bridge-actions.js");
  const shared = [];
  registerBridge({ register: d => shared.push(d) });
  assert.deepEqual(shared.map(d => d.name), SHARED);
  const tools = (await json("agent-manifest.json")).actions.agentTools;
  for (const d of shared) {
    assert.equal(d.availability, "bridge", d.name);
    assert.deepEqual(d.callerOrigins, ["*"], d.name);
    assert.equal(d.effect, "read", d.name);
    assert.ok(tools.includes(d.name), d.name);
  }
  // The bridge frame has no page: its module must not load the page's code.
  const source = await readFile(new URL("bridge/bridge-actions.js", DIR), "utf8");
  assert.deepEqual([...source.matchAll(/from "([^"]+)"/g)].map(m => m[1]), ["../letter.js"]);
  const letter = await readFile(new URL("letter.js", DIR), "utf8");
  assert.ok(!/\b(document|window|localStorage|navigator)\b|^import /m.test(letter));
});

test("the shared reads give the page's filing facts and the page's letter, and change no page", async () => {
  const { registerActions: registerBridge } = await import("../../companion/pide-el-expediente/bridge/bridge-actions.js");
  const shared = new Map();
  registerBridge({ register: d => shared.set(d.name, d) });
  const page = App.page.getState();
  const guide = shared.get("get_filing_guide").execute({});
  assert.deepEqual(guide.how_to_file, page.how_to_file);
  assert.ok(guide.how_to_file_es.some(f => f.includes("artículo 20.1")));
  assert.deepEqual(guide.can_ask_for.map(i => i.item), ["necesidad", "gasto", "factura", "completo"]);
  assert.equal(guide.al_limite.network, PARTNER.network);
  const request = { body: " Junta de Gobierno del Ayuntamiento de Ourense ", files: [CONTRACT], items: ["necesidad", "factura"] };
  const drafted = shared.get("draft_request").execute(request);
  assert.equal(drafted.ok, true);
  assert.equal(drafted.files, 1);
  assert.deepEqual(drafted.how_to_file, page.how_to_file);
  // Nothing on the page moved, and the page writes the same letter from the same request.
  assert.deepEqual(App.page.getState(), page);
  assert.equal(drafted.draft, composeDraft({ body: request.body.trim(), files: [CONTRACT], items: request.items }));
  assert.match(drafted.draft, /- expediente 2025058789, adjudicado el 23\/12\/2025, por 14\.445,00 € sin impuestos/);
  assert.match(drafted.draft, /\[Nombre y apellidos\]/);
  // Without items it asks for the page's default three; bad input is refused with the page's reasons.
  assert.match(shared.get("draft_request").execute({ body: "X" }).draft, /la aprobación del gasto y la factura de cada uno/);
  for (const bad of [{ body: " " }, { body: "X", files: [{ file_no: "1", official_record: "https://evil.example/x" }] }, { body: "X", items: ["todo"] }]) {
    const refused = shared.get("draft_request").execute(bad);
    assert.equal(refused.ok, false, JSON.stringify(bad));
    assert.ok(refused.reason);
  }
});

test("another site runs this network after its visitor agrees, with exactly the two shared reads", async () => {
  const AL = "https://al-limite-agent.vercel.app";
  const PDE = "https://pide-el-expediente.vercel.app";
  const ROUTER = "http://127.0.0.1:8791/v1";
  const KEY = "sk-test-not-a-real-key";
  const ASK = "Write the request letter for the Ayuntamiento de Ourense, file 2025058789.";
  const site = async name => JSON.parse(await readFile(new URL(`../../site/${name}`, import.meta.url), "utf8"));
  const router = new MockRouter(KEY, ASK, 1, 0);
  router.read("website_draft_request", { body: "Ayuntamiento de Ourense", files: [CONTRACT] });
  router.aim("pide_el_expediente", null);
  const web = new ExampleWeb(router, new URL(ROUTER).origin, KEY);
  web.serve(AL, fileURLToPath(new URL("../../site/", import.meta.url)));
  web.serve(PDE, fileURLToPath(DIR));
  // The calling page: Al límite's own files, with this site added as a partner. Node cannot
  // import a caller's action module over HTTP, so the caller is served without its actions.
  const caller = await site("agent-manifest.json");
  delete caller.actions;
  web.replace(`${AL}/agent-manifest.json`, { ...caller, allowed_peers: [PDE] });
  const network = await site("al_limite_guide.network.json");
  web.replace(`${AL}/al_limite_guide.network.json`, {
    ...network,
    link_labels: { [`${PDE}/pide_el_expediente`]: "Pide el expediente" },
    tools: network.tools.map(a => (a.name === "al_limite_guide" ? { ...a, tools: [...a.tools, `${PDE}/pide_el_expediente`] } : a)),
  });
  const cards = [];
  let result;
  web.setPage(AL);
  web.install();
  try {
    const engine = new Engine({ originUrl: AL, byokKey: KEY, routerOverride: ROUTER });
    engine.onConsent = async info => { cards.push(info); return "allow"; };
    result = await engine.runTurn("Draft a request for that contract's file.");
  } finally {
    web.restore();
  }
  assert.equal(cards.length, 1);
  assert.equal(cards[0].peerLabel, "Pide el expediente");
  assert.equal(cards[0].peerOrigin, "pide-el-expediente.vercel.app");
  assert.equal(web.frames[0].src, `${PDE}/bridge/action-bridge.html`);
  assert.deepEqual(web.frames[0].shared, SHARED);
  assert.deepEqual(web.frames.at(-1).executed, ["draft_request"]);
  const partner = router.partnerChats();
  assert.deepEqual([...partner[0].websiteTools].sort(), SHARED.map(n => `website_${n}`).sort());
  assert.match(partner.at(-1).lastToolResult, /A la atención de: Ayuntamiento de Ourense/);
  assert.match(partner.at(-1).lastToolResult, /expediente 2025058789, adjudicado el 23\/12\/2025/);
  assert.match(result.text, /^CALLER_FINAL: PARTNER_ANSWER: website_draft_request said/);
  assert.deepEqual(web.dialogs, []);
  assert.deepEqual(web.unexpected, []);
});

test("the companion network is valid, calls only Al límite, and builds with only the intended warning", async () => {
  const config = await json("pide_el_expediente.network.json");
  const manifest = await json("agent-manifest.json");
  const network = new AgentNetwork(config, "pide_el_expediente");
  assert.deepEqual(validateNetwork(network).errors, []);
  const front = network.getAgentSpec(network.findFrontMan());
  assert.deepEqual(front.tools, [PARTNER.network]);
  assert.equal(config.link_labels[PARTNER.network], "Al límite");
  assert.deepEqual(manifest.allowed_peers, [new URL(PARTNER.network).origin]);
  assert.equal(manifest.peer_policy.mode, "closed");
  assert.ok(front.instructions.includes("Never put names, emails, phone numbers or booking codes in a request."));
  assert.ok(front.instructions.includes("Never ask for the visitor's name, ID number, address or email"));
  const { stdout } = await promisify(execFile)(process.execPath, [
    "tools/agentify/scripts/build_network.mjs", "companion/pide-el-expediente/pide_el_expediente.hocon",
    "--manifest", "companion/pide-el-expediente/agent-manifest.json", "--check",
  ], { cwd: REPO });
  assert.deepEqual(stdout.split("\n").filter(l => l.startsWith("WARNING")), ['WARNING: No "cruse" block. The render_cruse tool and generative UI context will be off.']);
});

test("both sites keep the runtime byte for byte as the agentify-website skill ships it", async () => {
  const lines = (await readFile(new URL("../../tools/agentify/runtime.sha256", import.meta.url), "utf8")).split("\n").filter(l => l && !l.startsWith("#"));
  assert.ok(lines.length > 30);
  for (const dir of ["site/runtime/", "companion/pide-el-expediente/runtime/"]) {
    for (const line of lines) {
      const [hash, rel] = line.split(/\s+/);
      const body = (await readFile(new URL(`../../${dir}${rel}`, import.meta.url))).toString("utf8").replace(/\r\n/g, "\n");
      assert.equal(createHash("sha256").update(body).digest("hex"), hash, `${dir}${rel}`);
    }
  }
});
