/* Pide el expediente — the page: a request for public information (Spain's transparency law,
   Ley 19/2013) asking a public body for the files of specific minor contracts.
   It drafts the letter only. It sends nothing and keeps nothing: the visitor copies the letter,
   adds their own details and files it on the body's own e-office or transparency portal.
   Exports App.page, the operations the assistant can use (site-actions.js). */

import { ITEMS, ITEM_KEYS, FACTS, DEFAULT_ITEMS, checkRequest, composeDraft } from "./letter.js";

// The letter's own code is in letter.js; the page's tests and its actions import these from here.
export { composeDraft, PARTNER } from "./letter.js";

class RequestPage {
  constructor() {
    this.lang = (() => { try { return localStorage.getItem("pde-lang"); } catch { return null; } })()
      || ((navigator.language || "es").startsWith("es") ? "es" : "en");
    this.state = { body: "", files: [], items: [...DEFAULT_ITEMS] };
    this.version = 0;
  }

  facts() {
    return FACTS[this.lang];
  }

  /** The request as the page shows it, and the page's facts about filing it. */
  getState() {
    return {
      body: this.state.body,
      files: this.state.files.map(f => ({ ...f })),
      items: this.state.items.map(k => ITEMS[k].en),
      draft: composeDraft(this.state),
      how_to_file: FACTS.en,
      note: "The letter is a draft. The visitor adds their own name, ID number and contact address on the page; never ask for them.",
    };
  }

  /**
   * Fill the request: the body, the contract files and what to ask for. Checks everything
   * before changing anything; refuses with {ok: false, reason, field}.
   */
  fill({ body, files = [], items }) {
    const checked = checkRequest({ body, files, items }, this.state.items);
    if (!checked.ok) return checked;
    this.state = checked.request;
    this.version += 1;
    this.render();
    return { ok: true, files: this.state.files.length, draft: composeDraft(this.state) };
  }

  /** Read the visitor's own edits from the form (before the assistant overwrites nothing). */
  readForm() {
    const body = document.getElementById("f-body").value;
    const files = document.getElementById("f-files").value.split("\n").map(l => l.trim()).filter(Boolean).map(l => ({ file_no: l }));
    const items = ITEM_KEYS.filter(k => document.getElementById(`f-${k}`).checked);
    return { body, files, items };
  }

  render() {
    document.getElementById("f-body").value = this.state.body;
    document.getElementById("f-files").value = this.state.files.map(f => f.file_no).join("\n");
    for (const k of ITEM_KEYS) document.getElementById(`f-${k}`).checked = this.state.items.includes(k);
    document.getElementById("draft").value = composeDraft(this.state);
    document.getElementById("form-msg").textContent = "";
  }

  applyLang() {
    document.documentElement.lang = this.lang;
    document.title = this.lang === "es"
      ? "Pide el expediente · solicitud de acceso a contratos menores"
      : "Pide el expediente · request access to minor contracts";
    document.querySelectorAll("[data-es]").forEach(el => { el.textContent = el.dataset[this.lang]; });
    document.getElementById("facts").innerHTML = "";
    for (const f of this.facts()) {
      const li = document.createElement("li");
      li.textContent = f;
      document.getElementById("facts").append(li);
    }
    const b = document.getElementById("lang");
    b.textContent = this.lang === "es" ? "EN" : "ES";
    b.setAttribute("aria-label", this.lang === "es" ? "Switch to English" : "Cambiar a español");
    for (const k of ITEM_KEYS) document.getElementById(`l-${k}`).textContent = ITEMS[k][this.lang];
  }

  start() {
    this.applyLang();
    this.render();
    document.getElementById("lang").addEventListener("click", () => {
      this.lang = this.lang === "es" ? "en" : "es";
      try { localStorage.setItem("pde-lang", this.lang); } catch {}
      this.applyLang();
    });
    document.getElementById("request-form").addEventListener("submit", e => {
      e.preventDefault();
      const r = this.fill(this.readForm());
      document.getElementById("form-msg").textContent = r.ok ? "" : r.reason;
    });
    document.getElementById("copy").addEventListener("click", async () => {
      const text = document.getElementById("draft").value;
      try {
        await navigator.clipboard.writeText(text);
        document.getElementById("copy-msg").textContent = this.lang === "es" ? "Copiado." : "Copied.";
      } catch {
        document.getElementById("draft").select();
      }
    });
  }
}

export const App = { page: new RequestPage() };
if (typeof window !== "undefined") App.page.start();
