// The first screen: the one-click example questions, the path without a key and the pieces
// they lean on. Every body an example names must be in the published data, with the figures
// the page shows. Run: node --test "tests/agentic/*.test.mjs"
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { diskFetch, installFakeBrowser } from "./support/fake_browser.mjs";

// The page modules touch the browser when they load.
installFakeBrowser({ lang: "en" });
const { AgentTools } = await import("../../site/agent-tools.js");
const { SiteData } = await import("../../site/core.js");
const { COMPANION_URL, EXAMPLE_QUESTIONS } = await import("../../site/examples.js");
const { HonestyCheck } = await import("../../site/honesty.js");
const { AssistantMount } = await import("../../site/site.js");

const REPO = new URL("../../", import.meta.url);
const SITE = new URL("site/", REPO);
const COMPANION = new URL("companion/pide-el-expediente/", REPO);
const text = (path, base = SITE) => readFile(new URL(path, base), "utf8");
const json = async (path, base = SITE) => JSON.parse(await text(path, base));
const tools = new AgentTools(new SiteData(SITE.href, diskFetch()), "https://al-limite.example/");
const ASTURIAS = "EQ8350064E";

test("every example question is in both languages, and the English ones are the manifest's sample queries", async () => {
  const manifest = await json("agent-manifest.json");
  const samples = manifest.networks[0].sample_queries;
  assert.ok(EXAMPLE_QUESTIONS.length >= 3);
  for (const q of EXAMPLE_QUESTIONS) {
    assert.ok(q.en && q.es && q.id, JSON.stringify(q));
    assert.ok(samples.includes(q.en), `not a sample query: ${q.en}`);
  }
  assert.equal(new Set(EXAMPLE_QUESTIONS.map(q => q.id)).size, EXAMPLE_QUESTIONS.length);
  assert.equal(new URL(COMPANION_URL).origin, "https://pide-el-expediente.vercel.app");
});

test("every body an example question names is in the data, and the question accuses no one", async () => {
  for (const q of EXAMPLE_QUESTIONS) {
    for (const wording of [q.en, q.es]) {
      const report = HonestyCheck.check(wording, HonestyCheck.ledger([], [wording]));
      assert.deepEqual(report.accusatory, [], wording);
      assert.deepEqual(report.company_names, [], wording);
    }
    if (!q.body && !q.bodyQuery) continue;
    const found = await tools.lookUpBody(q.body ? { id: q.body } : { query: q.bodyQuery });
    assert.equal(found.ok, true, q.en);
    // The name the question uses finds that same body, as an agent would look it up.
    const byName = await tools.lookUpBody({ query: q.bodyQuery || found.body.name });
    assert.equal(byName.body.id, found.body.id, q.en);
    assert.ok(q.en.includes(q.bodyQuery || found.body.name), q.en);
    assert.ok(found.body.indicators.some(i => i.level !== "Sample too small"), q.en);
  }
});

test("the Asturias example gives the figures of the body's own page", async () => {
  const q = EXAMPLE_QUESTIONS.find(e => e.id === "asturias");
  assert.equal(q.body, ASTURIAS);
  const found = await tools.lookUpBody({ query: "Principado de Asturias" });
  assert.equal(found.body.id, ASTURIAS);
  const unit = await json(`data/u/${ASTURIAS}.json`);
  const ss = found.body.indicators.find(i => i.rule === "services_and_supplies");
  assert.equal(found.body.minor_contracts_analysed, unit.n);
  assert.equal(ss.contracts_near_limit, unit.reglas.ss.n_cerca);
  assert.equal(ss.expected_near_limit, unit.reglas.ss.esperado);
  assert.equal(ss.ratio_observed_to_expected, unit.reglas.ss.razon);
  assert.deepEqual(ss.ci95, [unit.reglas.ss.ic_inf, unit.reglas.ss.ic_sup]);
  assert.match(found.how_to_read, /not proof/);
  const list = await tools.listContracts({ query: "Principado de Asturias", limit: 5 });
  assert.equal(list.ok, true);
  assert.equal(list.contracts.length, 5);
  assert.ok(list.contracts.every(c => c.file_no && c.official_record.startsWith("https://contrataciondelestado.es/")));
});

test("a town council that is not in the data is refused, not guessed", async () => {
  // The town councils of Gijón and Oviedo do not publish on the national platform's open
  // dataset, so they are not example questions and the tool says the body is not there.
  for (const name of ["Ayuntamiento de Gijón", "Ayuntamiento de Oviedo"]) {
    const found = await tools.lookUpBody({ query: name });
    assert.equal(found.ok, false, name);
    assert.match(found.reason, /No body matches/);
  }
});

test("the chat asks for a key only when the site needs one from the visitor", () => {
  const engine = fields => ({ mockLLM: false, publisherFundedLLM: false, byokKey: "", ...fields });
  assert.equal(AssistantMount.needsKey(engine({})), true);
  assert.equal(AssistantMount.needsKey(engine({ byokKey: "demo" })), true);
  assert.equal(AssistantMount.needsKey(engine({ byokKey: "sk-visitor-0000" })), false);
  assert.equal(AssistantMount.needsKey(engine({ publisherFundedLLM: true })), false);
  assert.equal(AssistantMount.needsKey(engine({ mockLLM: true })), false);
});

test("the home page shows the example questions and the path without a key, and the runs have an anchor", async () => {
  const app = await text("app.js");
  assert.match(app, /data-question=/);
  assert.match(app, /href="#\/agentes\/runs"/);
  assert.match(app, /h === "agentes\/runs"/);
  for (const lang of ["en", "es"]) {
    assert.match(await text(`agentes.${lang}.html`), /<h2 id="recorded">/, lang);
  }
  const recorded = await text("runs/recorded.json");
  assert.ok(JSON.parse(recorded).runs.length >= 1);
  // Text that went through the wrong code page ("razÃ³n" for "razón") must not come back.
  assert.doesNotMatch(recorded, /Ã|Â/);
});

test("the second site's one-click questions are its sample queries, in both languages", async () => {
  const page = await text("index.html", COMPANION);
  const samples = (await json("agent-manifest.json", COMPANION)).networks[0].sample_queries;
  const buttons = [...page.matchAll(/<button[^>]*data-question[^>]*data-es="([^"]+)"[^>]*data-en="([^"]+)"/g)];
  assert.ok(buttons.length >= 2);
  for (const [, es, en] of buttons) {
    assert.ok(samples.includes(en), en);
    assert.ok(es.length > 20);
  }
  assert.match(page, /href="https:\/\/al-limite-agent\.vercel\.app\/#\/agentes\/runs"/);
  // The bodies those questions name are in Al límite's data.
  for (const name of ["Principado de Asturias", "Ayuntamiento de Ourense"]) {
    assert.ok(buttons.some(([, , en]) => en.includes(name)), name);
    assert.equal((await tools.lookUpBody({ query: name })).ok, true, name);
  }
});

test("the skill's runtime and scripts are each pinned to a named upstream commit", async () => {
  const pinned = (await text("tools/agentify/runtime.sha256", REPO)).split("\n")[0];
  const commit = pinned.match(/commit ([0-9a-f]{40})$/)?.[1];
  assert.ok(commit, pinned);
  const readme = await text("README.md", REPO);
  assert.ok(readme.includes(commit.slice(0, 7)));
  const scripts = (await text("tools/agentify/scripts/check_partner.mjs", REPO)).match(/\(commit ([0-9a-f]{7}),/)?.[1];
  assert.ok(scripts, "check_partner.mjs names the commit it was copied from");
  assert.ok(readme.includes(scripts));
  // Files the runtime gained after the first copy must be in both sites and in the list.
  const listed = (await text("tools/agentify/runtime.sha256", REPO));
  for (const file of ["otari-connect.js", "provider-http-error.js", "trusted-types.js", "enter-key.js"]) {
    assert.ok(listed.includes(`  ${file}\n`), file);
    await text(`runtime/${file}`);
    await text(`runtime/${file}`, COMPANION);
  }
});
