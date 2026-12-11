"""Browser check with no model: the real pages and the real runtime in headless Chromium, with
tests/agentic/replay_router.mjs standing in for the model. The router replays the tool calls
and final answers of two runs recorded with a real model on 22 November 2026, so this checks
the page, not a model: the example question typed with one click, the code check under the
answer, the consent card on the second site, the read through Al límite's bridge and the
request filled in with what that read returned.

Screenshots taken with --shots show a replay, and their captions must say so.

Usage (three local servers first: npm run serve on --port 8791, the second site on 8792 with
--open-as localhost, and node tests/agentic/replay_router.mjs --port 8793):
  python -I tests/agentic/browser_replay.py --site http://127.0.0.1:8791/ \
      --second http://localhost:8792/ --router http://127.0.0.1:8793/v1 [--shots DIR]

--site may be the public site: the steps without a model then run on it. A public HTTPS page
cannot call a router on this computer, so the step with the replayed model needs a local copy
(--model-site), and the second site is always a local copy. That copy still loads Al límite's
published network and reads through its published bridge.
"""
import argparse
import json
import pathlib
import sys
import urllib.request

from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument("--site", required=True)
ap.add_argument("--model-site", default="", help="the copy of the site for the step with the replayed model; default: --site")
ap.add_argument("--second", required=True)
ap.add_argument("--router", required=True)
ap.add_argument("--shots", default="")
ap.add_argument("--width", type=int, default=1280)
ap.add_argument("--height", type=int, default=800)
a = ap.parse_args()
sys.stdout.reconfigure(encoding="utf-8")
shots = pathlib.Path(a.shots) if a.shots else None
if shots:
    shots.mkdir(parents=True, exist_ok=True)

SETUP = """(([router, model]) => {
  // The tab's model setup, as the settings panel saves it (runtime/byok.js).
  try {
    sessionStorage.setItem("nsweb-byok-tab-key", "replay-no-key");
    sessionStorage.setItem("nsweb-byok-router", router);
    sessionStorage.setItem("nsweb-byok-model", model);
  } catch (e) {}
})"""
OURENSE = "Does the Ayuntamiento de Ourense have many contracts just under the limit?"
REQUEST = "Draft a request for the files of the Ayuntamiento de Ourense's contracts just under the limit."
errors = []
missing = []
failed = []


def check(ok, what):
    print(("ok   " if ok else "FAIL ") + what)
    if not ok:
        failed.append(what)


def shot(page, name):
    if shots:
        page.screenshot(path=str(shots / name))


def new_page(browser, with_model):
    ctx = browser.new_context(locale="en-GB", viewport={"width": a.width, "height": a.height})
    if with_model:
        ctx.add_init_script(f"{SETUP}({json.dumps([a.router, 'replay'])})")
    page = ctx.new_page()
    page.on("console", lambda m: errors.append(f"console: {m.text}") if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.on("response", lambda r: missing.append(r.url) if r.status >= 400 else None)
    return ctx, page


def wait_turn(page, seconds=90):
    page.wait_for_selector('.ns-inputbar[data-turn-active="true"]', timeout=20000)
    for _ in range(seconds * 2):
        if page.query_selector('.ns-inputbar[data-turn-active="false"]'):
            return True
        page.wait_for_timeout(500)
    return False


with sync_playwright() as p:
    b = p.chromium.launch()

    # 1. Home, no key: the example questions, and what one click does.
    ctx, page = new_page(b, False)
    page.goto(a.site, wait_until="networkidle")
    page.wait_for_selector(".askbox .q[data-question]")
    box = page.evaluate("() => { const r = document.querySelector('.askbox').getBoundingClientRect(); return [r.top, r.bottom, innerHeight]; }")
    check(box[0] >= 0 and box[1] <= box[2], f"the example questions are on the first screen ({round(box[1])} of {box[2]} px)")
    first = page.inner_text(".askbox .q[data-question] >> nth=0")
    shot(page, "1-home-example-questions.png")
    page.click(".askbox .q[data-question] >> nth=0")
    page.wait_for_selector("#ns-input", timeout=30000)
    page.wait_for_timeout(600)
    check(page.input_value("#ns-input") == first, "one click types the question in the chat")
    check(page.locator("#assistant-status a").count() == 2, "without a key the status links to the settings and to the recorded runs")
    check(page.locator("#ns-connect-otari").count() == 1 and page.locator("#ns-connect-openrouter").count() == 1, "Connect with Otari and Connect with OpenRouter are offered")
    page.click("#assistant-status a >> nth=1")
    page.wait_for_selector(".recorded .rstamp", timeout=15000)
    page.wait_for_timeout(500)
    check(page.evaluate("location.hash") == "#/agentes/runs", "the link opens the recorded runs")
    page.click("#assistant-close")
    page.evaluate("() => document.getElementById('recorded').scrollIntoView()")
    page.wait_for_timeout(300)
    shot(page, "2-recorded-answer-with-code-check.png")
    ctx.close()

    # 2. Al límite with the replayed model: the answer and the code check under it.
    ctx, page = new_page(b, True)
    page.goto((a.model_site or a.site) + "?ask", wait_until="load")
    page.wait_for_selector("#ns-input", timeout=30000)
    page.wait_for_timeout(1000)
    page.fill("#ns-input", OURENSE)
    page.click("#ns-send")
    check(wait_turn(page), "Al límite: the turn ends")
    page.wait_for_selector("#agent-app .honesty", timeout=10000)
    stamp = page.inner_text("#agent-app .honesty")
    print("     stamp:", " ".join(stamp.split()))
    check("8 of 8" in stamp and page.locator("#agent-app .honesty.pass").count() == 1, "Al límite: the code check passes the replayed answer, 8 of 8 figures")
    shot(page, "replay-al-limite-answer-with-stamp.png")
    ctx.close()

    # 3. The second site: consent card, Al límite's network in this page, the request filled in.
    ctx, page = new_page(b, True)
    page.goto(a.second, wait_until="load")
    page.wait_for_selector("#ns-input", timeout=30000)
    page.wait_for_timeout(1000)
    check(page.locator(".try .q[data-question]").count() >= 2, "second site: one-click questions on the page")
    page.locator(".try .q[data-question]", has_text="Ourense").click()
    page.wait_for_selector(".ns-consent-actions button", timeout=30000)
    page.wait_for_timeout(400)
    card = page.inner_text("#ns-msgs .ns-consent")
    print("     card:", " ".join(card.split())[:200])
    check("al-limite-agent.vercel.app" in card or "Al límite" in card, "second site: the consent card names Al límite")
    page.evaluate("() => document.querySelector('#ns-msgs .ns-consent').scrollIntoView({ block: 'center' })")
    page.wait_for_timeout(300)
    shot(page, "3-second-site-consent-card-replay.png")
    for cand in page.query_selector_all(".ns-consent-actions button"):
        if cand.inner_text().strip().lower().startswith("allow"):
            cand.click()
            break
    done = False
    for _ in range(240):
        if page.query_selector('.ns-inputbar[data-turn-active="false"]'):
            done = True
            break
        page.wait_for_timeout(500)
    check(done, "second site: the turn ends")
    page.wait_for_timeout(800)
    letter = page.input_value("#draft")
    files = page.input_value("#f-files")
    check("Ayuntamiento de Ourense" in page.input_value("#f-body"), "second site: the body is filled in")
    check(len([x for x in files.splitlines() if x.strip()]) == 5, "second site: five file numbers are filled in")
    check("2025058789" in letter and "contrataciondelestado.es" in letter, "second site: the letter holds the file numbers and official links")
    trace = page.evaluate("""() => window.__nsweb.trace.events.filter(e => e.phase === 'end' && e.kind === 'tool').map(e => [e.tool, e.status, (e.resultPreview || '').slice(0, 120)])""")
    listed = [t for t in trace if t[0] == "website_list_contracts_near_limit"]
    check(bool(listed) and listed[0][1] == "ok" and "/al_limite_guide#list_contracts_near_limit" in listed[0][2], "second site: the contracts were read through Al límite's bridge, in this page")
    # The same five contracts as the body's page on Al límite: its newest just under the limit.
    unit = json.load(urllib.request.urlopen(a.site + "data/u/30985210142281.json", timeout=20))
    newest = [c["e"] for c in unit["reglas"]["ss"]["contratos"][:5]]
    check([x.strip() for x in files.splitlines() if x.strip()] == newest, "second site: the file numbers are the five newest on the body's page in Al límite")
    remote = page.evaluate("""() => window.__nsweb.trace.events.filter(e => e.phase === 'end' && e.kind === 'remote_call').map(e => [e.peerOrigin, e.status, Object.keys((e.requestPayload || {}).sly_data || {})])""")
    print("     remote call:", remote)
    check(bool(remote) and remote[0][1] == "ok" and remote[0][2] == [], "second site: the call to Al límite succeeds and carries no sly_data")
    page.evaluate("() => document.getElementById('form-h').scrollIntoView()")
    page.wait_for_timeout(300)
    shot(page, "4-second-site-drafted-request-replay.png")
    ctx.close()
    b.close()

print("console errors:", errors or "none")
# The runtime asks a saved router for /agent-manifest.json, to see whether it is another site's
# published mock. The replay router has none, so that 404 is expected.
unexpected = [u for u in missing if not u.endswith(":" + a.router.split(":")[-1].split("/")[0] + "/agent-manifest.json")]
print("responses with an error status, other than the router's missing manifest:", unexpected or "none")
check(not unexpected, "no page file is missing")
print("FAILED: " + "; ".join(failed) if failed else "all browser checks passed")
sys.exit(1 if failed else 0)
