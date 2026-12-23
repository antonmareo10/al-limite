# Al límite agents

**Ask whether your own public body's no-tender contracts pile up just under the legal limit. Agents in your browser answer from open data, code checks every figure, and a second site drafts the request for the files.**

This branch (`agentic-web`) is the entry to the Open Agentic Web Challenge.

- Site: <https://al-limite-agent.vercel.app/>. The chat needs no key: the site pays for a small hosted model, within a daily limit. Recorded runs: <https://al-limite-agent.vercel.app/#/agentes/runs>
- Second site, on another origin: <https://pide-el-expediente.vercel.app/> (no key needed there either)
- Video (1:47, captions): <https://youtu.be/aWZOPN1iYDk> · Devpost: <https://devpost.com/software/al-limite-agents>
- Network file: `https://al-limite-agent.vercel.app/al_limite_guide.network.json` · MCP: `https://al-limite-agent.vercel.app/api/mcp`
- What is new for the challenge, file by file: [Agents on the open agentic web](#agents-on-the-open-agentic-web). `npm test` runs 63 tests, 9 of them the specification's section 6 checks. The challenge's own checker passes on the live site (27 passed, 0 failed, 1 informational, 22 December 2026, with a real model answering through the site's router): [docs/conformance/](docs/conformance/).

The rest of this README describes the original site without agents (15–16 November 2026), still live at <https://al-limite-two.vercel.app/>.

---

# Al límite

**A watchdog for Spanish minor public contracts that land just under the legal limit.**
Search any public body, see its "wall" of contracts right below €15,000, how many you would expect instead, how
sure we can be, the contracts themselves (linked to the official platform) and a plain-language explanation
written with a small open AI model that runs on a laptop and is checked sentence by sentence.

*Resumen en español:* buscador de organismos públicos españoles que muestra cuántos de sus contratos menores se
quedan justo por debajo del límite legal (15.000 € en servicios y suministros, 40.000 € en obras), cuántos cabría
esperar, con qué incertidumbre, y una explicación en lenguaje claro generada con un modelo abierto en local y
verificada automáticamente. Es un indicador estadístico, no una acusación.

**[Live demo](https://al-limite-two.vercel.app)** (opens in English or Spanish to match your browser; nothing to
install) · **[2½-minute video](https://youtu.be/kv5HzLWF5oY)** ·
**[Devpost page](https://devpost.com/software/al-limite-who-keeps-landing-just-under-the-legal-limit)**

[![Home page: search box and three one-click examples](docs/home.png)](https://al-limite-two.vercel.app)
[![A body's page: observed, expected and the 95% interval](docs/body.png)](https://al-limite-two.vercel.app/#/u/30985210142281)

**New on the `agentic-web` branch (from 22 November 2026):** Al límite is also an *open agentic website*
([live](https://al-limite-agent.vercel.app/?ask)). Two AI agents answer questions from the site's own data in your
browser, on a small hosted model the site pays for or on your own model and key, and code checks every answer
before you read it; other agent sites can run
the same network and read the same data. See [Agents on the open agentic web](#agents-on-the-open-agentic-web)
and the [1:47 video of the agents](https://youtu.be/aWZOPN1iYDk).

Built from scratch on 15–16 November 2026 as a solo student hackathon project. It is one project, entered in
SLAY HACKS, Code for Change, LaunchPad Hacks, AI OpenBuild, Silicon Valley Buildathon and GenHacks (all on
Devpost; the build dates fall inside the submission period of each). See
[How and when this was built](#how-and-when-this-was-built).

## The problem

In Spain a public body can award a *contrato menor* (minor contract) directly, with no tender, if its estimated
value is below €15,000 for services and supplies or €40,000 for works, VAT excluded (Ley 9/2017, art. 118).
Splitting a contract to stay under the limit is forbidden (art. 99.2), but nobody watches the distribution of
amounts: Spain's own procurement supervisor has said it lacks aggregated data on minor contracts.

When amounts pile up just under a threshold ("bunching"), the threshold is shaping how prices are set or how
contracts are defined. It is a known red flag used by auditors and economists. **It is not proof of wrongdoing.**
A citizen, a local journalist or a councillor has no easy way to see whether it happens in their town.

## What it does

- **Search** 7,663 contracting bodies and 963 entities (town councils, ministries, universities, public companies).
- **The wall**: a histogram of the body's contract amounts with the legal limit, the band right under it and
  the reference band used to work out what would be expected.
- **Observed vs expected** with an exact 95% confidence interval, a small-sample warning and a four-level label
  (signal / weak hint / no signal / sample too small).
- **The contracts** just under the limit, each linked to its official publication, repeat awardees
  (pseudonymised) and the month-by-month pattern (is it a December effect?).
- **A plain-language explanation** in Spanish and English: what the data shows, what it cannot show, what to check.
- **A ranking** of bodies where the signal is strongest, sorted by the cautious end of the interval.
- **A method page** with every decision, check and limitation.

Spanish UI with an English toggle. Static site, no backend, no tracking, works on a phone.

## Headline numbers (2023–2025)

| | Services and supplies | Works |
|---|---|---|
| Minor contracts analysed | 1,374,964 | 95,831 |
| Just under the limit | 68,251 (€14,000–15,000] | 13,484 (€37,500–40,000] |
| Expected from the reference band | 19,009 | 3,171 |
| Observed / expected | **3.59** (95% CI 3.56–3.63) | **4.25** (95% CI 4.15–4.35) |
| Bodies with a bunching signal | 684 of 1,243 assessable | 121 of 174 assessable |

The ratio is stable across the three years (3.58, 3.58, 3.61) and across the twelve months (3.4 to 3.8), so it
is not a year-end effect. Moving a fake "limit" in €500 steps from €7,000 upwards gives ratios below 1
(0.3 to 0.9) at every position up to €13,500, round numbers like €10,000 and €12,000 included; the ratio only
takes off when the band reaches the real limit. So it is not a taste for round numbers either.
All figures are in [`resultados/cifras.json`](resultados/cifras.json) and are regenerated by one command.

## How the AI is used, and its limits

No AI computes any number. A language model is used for one job: turning each flagged body's statistics into an
explanation a neighbour can read.

- **Open model, run locally.** Qwen3-4B (Apache 2.0) through llama.cpp on a laptop's integrated GPU. No paid API,
  no account, no data leaves the machine. Explanations are precomputed, so the site needs no model at runtime.
- **The model never rewrites a figure.** The code writes each fact as an exact sentence. The model receives the
  list, *chooses* which facts matter most for that body, and *writes in its own words* the caveats and the
  concrete things to check. Its output is constrained to a JSON schema by grammar-based decoding.
- **Every text is verified** (`allimite/explain.py::verificar`): each sentence containing digits must match a fact
  (same numbers, near-identical wording); the three core facts must be present; no digits in the model's own
  sections; citations must point to real contracts; no accusatory vocabulary; the caveat must be there.
  Three failed drafts → a fixed template, labelled as such on the page. Everything is verified again when the
  site is built.
- **No names.** The model never sees awardee names; the site shows awardees as letters and links to the official
  record.
- **What we learned.** We first let the model write the data paragraph. A 4B model copied the numbers right and
  still got the meaning wrong ("34.2% of contracts…" for a ratio of 34.2; the wrong band). A number-matching
  check did not catch that. So we moved the figures out of the model's hands. The rejected drafts are kept in
  `resultados/explicaciones.json`.
- **Limits.** The verifier checks figures, structure and tone, not whether each suggestion is the most useful
  one. The texts are labelled as AI-generated and always sit next to the data they describe.

## What was tested, what failed and what changed

All counts below come from `resultados/cifras.json` and `resultados/explicaciones.json` in this repository.

- **First design, dropped after testing.** The model wrote the data paragraph and a checker confirmed that every
  number in it was one of the computed ones. Reading the outputs showed texts that passed the checker and were
  still wrong (a ratio of 34.2 presented as "34.2% of contracts", the wrong price band). The fix was to change
  the design, so the model never restates a figure.
- **What the verifier caught in the final run.** It rejected 1,208 drafts (833 in English, 375 in Spanish):
  1,077 put figures in the model's own sections, 99 lacked the caveat, 55 cited a contract that does not exist,
  36 used accusatory wording or spoke of contract splitting outside the caveat, and 11 were too long (a draft can
  fail for more than one reason). 314 of the 893 flagged pages passed first time in both languages.
- **Where the model still fails.** After three failed drafts the page gets a fixed template, labelled as such:
  166 of the 1,786 texts (37 in Spanish, 129 in English). The 4B model is clearly weaker in English.
- **Statistics.** 52 automated tests, including simulations of the interval's coverage and of the false-positive
  rate; an independent recount in plain SQL (`python -m allimite.check`) that must match the published figures;
  the fake-limit sweep and the by-year and by-month checks described above.
- **Website.** Checked in a headless browser (Playwright) in Spanish and English, at desktop width and at 390 px,
  light and dark: no console errors and no horizontal scrolling. That review led to round axis steps, the town
  council ranked above the provincial body when you search a town's name, and the one-click examples on the home
  page for visitors who do not know Spanish body names.
- **Not done.** No one outside the project has tested it yet, and no audit institution has reviewed the list.

## Method in short

For services and supplies: *near* = (€14,000, €15,000], *reference* = (€9,000, €14,000], five times as wide.
Expected = reference count / 5. Ratio = near / expected. For works: (€37,500, €40,000] and (€25,000, €37,500].
The reference is conservative, because dearer contracts are normally rarer.

Uncertainty: counts are treated as Poisson; conditional on the window total the near count is binomial, which
gives an exact (Clopper-Pearson) interval for the ratio and a one-sided test of ratio = 1. P-values are
corrected across bodies with Benjamini-Hochberg. A body gets a **signal** only with ≥30 contracts in the window,
≥10 near the limit, q < 0.01 and a lower interval bound ≥ 2.

Full method, checks and limitations: `site/metodo.en.html` (the Method page of the site).

Things this cannot tell you: whether any contract was actually split (that takes reading the files); the legal
limit refers to estimated value while we use award amounts; research bodies have a higher limit in some cases;
the data are entered by each body and contain errors; only bodies hosted on the national platform are covered
(regional platforms such as Catalonia's or the Basque Country's are not in this dataset).

## Reproduce everything

```bash
pip install -r requirements.txt
python -m allimite todo      # download (1.1 GB) → SQLite → analysis → explanations → site data
python -m pytest             # 52 tests: parser, bin edges, interval coverage, false-positive rate, verifier
python -m allimite.check     # recounts the national figures with independent SQL and compares
python -m allimite servir    # http://127.0.0.1:8000
```

`todo` runs `descargar`, `leer`, `analizar` and `explicar` in order; each can be run on its own.
Data live outside the repo (set `ALLIMITE_DATA` to choose where; default in `allimite/config.py`).
The site only needs `site/`, which already contains the precomputed data, so the last command is enough to see it.

To regenerate the explanations you need a local llama.cpp server (any recent release) with the model:

```bash
llama-server -m Qwen3-4B-Q4_K_M.gguf --host 127.0.0.1 --port 8089 -c 4096 -ngl 99
python -m allimite explicar
```

Without a server, `todo` keeps the saved explanations whose facts have not changed and drops the rest.

## Repository

```
allimite/   fetch.py (polite download + manifest)   parse.py (ATOM/CODICE → SQLite)
            stats.py (indicator, interval, FDR)     analyze.py (everything the site shows)
            explain.py (facts, model call, verifier) check.py (independent recount)
            cpv.py, config.py, __main__.py
tests/      test_stats.py, test_explain.py, test_parse.py, test_site.py
site/       index.html, app.js, style.css, metodo.*.html, data/ (precomputed JSON)
resultados/ cifras.json, ranking_*.csv, explicaciones.json (texts and rejected drafts)
```

No JavaScript dependencies and no build step. Python: numpy, pandas, scipy, lxml, requests.

## Data, licence and attribution

- **Data:** Plataforma de Contratación del Sector Público (Dirección General del Patrimonio del Estado, Ministerio
  de Hacienda), open dataset "Contratos menores publicados en los perfiles del contratante ubicados en la
  Plataforma", yearly files 2023–2026, downloaded on 15 November 2026. Reuse under Spain's Ley 37/2007; the
  platform's legal notice authorises reproduction of its contents provided the source is cited. The URL, size and
  SHA-256 of each file are in `resultados/cifras.json` (`fuente`). This project is not affiliated with or endorsed
  by the Ministry.
- **Code:** MIT, © 2026 Antonio González Fernández.
- **Model:** Qwen3-4B, Apache 2.0 (Alibaba Cloud). **Runtime:** llama.cpp, MIT.

## How and when this was built

- **Built from scratch on 15–16 November 2026** (see the git history; first commit 15 Nov 2026, 17:28 CET) for
  SLAY HACKS on Devpost, and entered as the same project in Code for Change, LaunchPad Hacks, AI OpenBuild,
  Silicon Valley Buildathon and GenHacks. All code in this repository was written from 15 November 2026 on;
  later commits are small fixes.
- **Prior work it builds on (ideas, not code):** the question comes from my earlier data-journalism pieces for
  the Open Data Bizkaia data-journalism challenge (November 2026), one of which looked at minor contracts in
  Bizkaia. That pipeline was not reused: this is a new national analysis, written from scratch, with the
  confidence intervals, the fake-threshold check and the verified AI explanations added here.
- **Figures:** every figure on the site is computed by the code and re-checked by an independent recount
  (`check.py`).
- The six entries share one Devpost page, which lists all six events.

## Responsible use

The ranking is a list of where to look, not a list of offenders. A high ratio can come from market prices, fixed
budgets or separate needs. Please do not present these figures as evidence that a body, a person or a company
broke the law.

## Agents on the open agentic web

Added from 22 November 2026, on the `agentic-web` branch, for the
[Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/). It follows Cognizant AI Lab's
[Worldwide Agentic Web MVP specification](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md)
and was built with that repository's `agentify-website` skill. Everything above (data, statistics, site) predates it;
what is new is listed here.

- **Site:** <https://al-limite-agent.vercel.app/>. The first screen says what the agents add to the charts and
  has example questions that start a chat with one click (or press *Ask the agents*, or open `/?ask`). The
  [Agents page](https://al-limite-agent.vercel.app/#/agentes/runs) explains them and shows recorded runs for
  visitors without a key. The original site, without agents, stays at <https://al-limite-two.vercel.app/>.
- **MCP server** (read-only, same six reads): `https://al-limite-agent.vercel.app/api/mcp`. Agents learn to use it
  from its [SKILL.md](https://al-limite-agent.vercel.app/skills/al-limite-mcp/SKILL.md)
  ([Agent Skills](https://agentskills.io/specification) format, `site/skills/al-limite-mcp/`).
- **Network URL** (for other agent sites): `https://al-limite-agent.vercel.app/al_limite_guide`
- **Video** (1:47, captions): <https://youtu.be/aWZOPN1iYDk> · Devpost: <https://devpost.com/software/al-limite-agents>
- **Second site, on another origin:** <https://pide-el-expediente.vercel.app/> drafts a request under Spain's
  transparency law to see the files of a body's contracts, and asks Al límite's network for them after the
  visitor agrees on a consent card (`companion/pide-el-expediente/`).
  It also shares two public reads with every agent site through its own bridge: `get_filing_guide` (who can
  ask, what to include, where to file, the one-month deadline) and `draft_request` (the letter, with placeholders).

### What runs where

| Piece | File | What it does |
|---|---|---|
| Network | `site/al_limite_guide.hocon` → `al_limite_guide.network.json` | Two agents: **al_limite_guide** reads the data and drafts the answer; **caution_check** runs the honesty check on the draft and fixes it (Neuro SAN HOCON, built and validated with the skill's `build_network.mjs`) |
| Site actions | `site/agent-tools.js`, `site/site-actions.js` | `look_up_body`, `list_contracts_near_limit`, `get_ranking`, `get_national_overview`, `get_method`, `check_answer` (reads) and `open_body_page` (opens a body's page behind the chat) |
| Shared reads | `site/bridge/bridge-actions.js` | The six reads, shared with every agent site (`EVERY_SITE`, `"*"`): each returns only public data the site already shows. The one write, `open_body_page`, is not shared |
| Honesty check | `site/honesty.js` | Deterministic code, no model (see below) |
| Data and rules | `site/core.js` | The page and the agents use the same search, ranking and method code |
| MCP server | `site/mcp-server.js`, `site/api/mcp.js` | The six reads over MCP (Streamable HTTP, 2025-06-18), validated with the runtime's own validator |
| MCP skill | `site/skills/al-limite-mcp/SKILL.md` | What the server does, its tools, examples and limits, for any agent; `tests/agentic/skill.test.mjs` runs every example against the data |
| Agents page | `site/agentes.*.html`, `site/runs/recorded.json` | How the agents work, and recorded runs built from `docs/agentic-runs/` by `tests/agentic/make_recorded.ps1` |
| Runtime | `site/runtime/` | nsdeploy's browser runtime as shipped by the skill at upstream commit `02f289a` (20 December 2026), byte for byte (`tools/agentify/runtime.sha256`) |
| Example questions | `site/examples.js` | The one-click questions on the home page; a test looks up every body they name in the data |
| Site-funded router | `site/api/llm/chat/completions.js` (and the same file in `companion/pide-el-expediente/api/`; a test compares them) | The default router for visitors without a key (spec section 4, `publisher_funded`): only that site's pages, one model, short answers and a daily limit; the key stays on the server |
| Publication | `agent-manifest.json`, `links.json`, `agent-mcp.json`, `.well-known/nsdeploy*.json`, `vercel.json` | Manifest with the default router (the site's own, paid by the site; a visitor's own key goes to hosted Otari) and a closed peer policy; CORS on the public files; CSP on the page and the sandbox worker |

The agents run in the visitor's browser. Without a key of the visitor's own, their model calls go through the
site's router (`site/api/llm/chat/completions.js`) to a small hosted model the site pays for
(`alibaba/qwen3.8-flash`, through Otari's EU endpoint), with the page data they read; the router does not log
the conversation, only a provider's error if one happens. Its key is a Vercel environment variable, capped at $5 a month by the provider, for that one
model only and with no provider-side tools. The function serves only this site's own pages (any other origin gets 403), forces
the model and a 900-token reply, and stops at 1,500 calls a day and 200 per visitor an hour, counted in memory on
each instance. Past a limit, or with the provider out of credit, it still answers with status 200: a chat reply
that asks for the visitor's own key, as the challenge's FAQ of 17 December allows (the conformance check counts a
429 or 5xx from the page's router as a site down). With a key of the visitor's own, set in *AI model settings*, the calls go straight to the provider
the visitor picks, the key stays in that browser, and nothing goes through any server of this project.

### The honesty check

The original site's rule (no AI writes a number) cannot hold in a chat, so the rule moves to the boundary: code
checks every answer.

- Every figure in the answer must be found in what Al límite's tools returned for that answer (rounding a decimal
  is fine; a count must match exactly). A percentage the model computed, or a figure from an earlier answer
  repeated from memory, is flagged.
- Each ratio must come with its 95% interval; an answer about a body's indicator must say it is not proof; no
  accusatory wording outside a negation; no company names (awardees are letters, as on the site).
- It runs twice: **in the network**, where `caution_check` calls `website_check_answer` on the draft (this travels
  with the network to other sites, through the bridge), and **in the page**, under every answer, whatever the model
  did. The page check uses only what the tools returned for that answer, so a model cannot talk its way past it.
- Limits: it checks figures, structure and tone, not meaning. A real number used for the wrong thing (a body's
  figure presented as the national one) passes if the tools returned it for that answer. A made-up figure that
  happens to equal a real one passes too.

### Interoperability checks (spec section 6)

`npm test` (Node 22+, no dependencies) runs the agent tests with the real runtime and a scripted model, with no
network: the tools against the data files, the honesty check, the network and actions, the MCP server and the
examples in its SKILL.md, and every check in section 6
between Al límite and the second site, served under their public URLs: a published multi-agent network and
manifest; the site's default router and model and the visitor's own (BYOK); an internal agent and site actions;
loading the exact network from a second origin after consent and running it in the caller's page with Al límite's
shared reads; the key never reaching the second site, which cannot change the caller's router or model; `sly_data`
absent unless a named field is allowed; and visible errors for a declined card, a denied origin, an invalid network,
a composition cycle and an over-budget request. `python -m pytest` still runs the original 52 tests.

`tests/agentic/browser_run.py` drives the real page in headless Chromium against any OpenAI-compatible endpoint
and records every agent and tool call. It is how the site was tried with a local open model (Qwen3 through
llama.cpp), with no paid API.

`tests/agentic/browser_replay.py` checks the pages themselves in headless Chromium with no model:
`tests/agentic/replay_router.mjs` stands in for the model and replays the tool calls and answers of two of those
recorded runs. It covers the one-click example question, the code check under the answer, the consent card on the
second site, the read through Al límite's bridge and the request filled in with the five newest contracts. It is
a check of the pages after a runtime update, not a model run, and anything made with it is a replay.

### Try it

1. Open <https://al-limite-agent.vercel.app/> and select one of the example questions, for example *Does the
   Principado de Asturias have many contracts just under the limit?* No key is needed: the site pays for a small
   hosted model, within a daily limit. An answer takes about a minute.
2. To use your own model instead, open *AI model settings* and select *Connect with Otari* or *Connect with
   OpenRouter* (nothing to copy), or pick a provider and paste a key. Use a key with a low spending limit, and
   afterwards delete the setup under *Advanced settings* and close the tab.

A local model works from a local copy of the site (`npm run serve`, then <http://127.0.0.1:8080/?ask>), with
*Provider URL* `http://127.0.0.1:8089/v1`, *Model* `qwen3-4b` and any key text, against a llama.cpp server started
as `llama-server -m Qwen3-4B-Q4_K_M.gguf --port 8089 --jinja --alias qwen3-4b -c 16384` with the environment
variable `LLAMA_ARG_CHAT_TEMPLATE_KWARGS={"enable_thinking":false}`. Browsers block a public HTTPS page from
calling a local address, so the hosted site needs a hosted provider.

### Build and check

```bash
npm run build:agents   # HOCON → network JSON for both sites, with the skill's checks
npm test               # Node tests for the agents
node tools/agentify/scripts/check_partner.mjs https://al-limite-agent.vercel.app/al_limite_guide
```

`tools/agentify/` holds the skill's build, serve and partner-check scripts (Apache-2.0, `tools/agentify/LICENSE`),
copied from `cognizant-ai-labs/agentic-web`: the runtime at commit `02f289a`
(20 December 2026), for its fix to Connect with Otari, and the scripts at commit `ddbb57a` (11 December 2026),
which built the network files; the first copy was at `e342997` (21 November). `tests/agentic/support/` adapts its scripted
router and fake web for the section 6 tests.

### Known limits

- Static hosting with the skill's patched copy of nsdeploy's runtime. The runtime offers every `website_*` tool to
  every agent, so `caution_check` is scoped by its instructions only.
- Small models skip steps. In local runs Qwen3-4B read the right data but never called `caution_check` (0 of 7
  questions); Qwen3-8B called it in 2 of 7. The page check still ran under every answer. The runs are in
  `docs/agentic-runs/`, and five of them are on the site's Agents page, after the three hosted ones below.
- One hosted model tried. On 21 December 2026 three questions and *Pide el expediente* ran live on Otari's default
  `alibaba/qwen3.8-flash`, for about $0.03: all passed the page check, in 41 to 77 seconds, after two fixes (a
  year given as a field name is now traced, with a test; `caution_check` now checks once instead of re-checking
  its own draft until the 90 seconds ran out). On 22 December 2026 the same three questions ran again on the live
  site with no key, through the site's own router to the same model: all three passed the page check (19 of 19, 53
  of 53 and 39 of 39 figures found in the data read), in 40 to 46 seconds, and *Pide el expediente*, with no key
  and its own copy of the router, filled in the request for the Diputación Provincial de Ourense in 66 seconds
  (`docs/agentic-runs/2026-12-22/`).
- The chat interface comes from the runtime and is in English; the site and the agents' answers are in Spanish or
  English.
- The network file, including the instructions, is public, as the spec intends.
