// The actions Pide el expediente shares with other agent sites, through its action bridge.
// The build names this file in bridge/agent-manifest.json. When another site's assistant runs
// this site's network, the bridge loads this file in a hidden frame on this site's origin, which
// has no page. Only the names in the manifest's "actions.agentTools" reach the partner's agents.
//
// Both are reads that return only what the public page already shows to anyone: its facts about
// filing a request, and the letter it writes for the body and contracts the caller gives. So
// each one is shared with every site through EVERY_SITE, as the agentify-website skill's bridge
// template does. The page's own actions are not shared: get_request reads what one visitor
// typed, and fill_request is a write, and the partner's visitor is not on this page.
import { ITEMS, ITEM_KEYS, FACTS, PARTNER, REQUEST_INPUT, checkRequest, composeDraft } from "../letter.js";

class BridgeActions {
  /**
   * Every site on the web, for a read that returns only what the public page shows. Writes
   * never use it.
   */
  static EVERY_SITE = ["*"];

  /**
   * The site's page, where a visitor edits the letter and copies it.
   */
  static PAGE = new URL("../", import.meta.url).href;

  /**
   * Register the shared reads.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    for (const definition of [BridgeActions.filingGuideAction(), BridgeActions.draftRequestAction()]) {
      actions.register({ ...definition, effect: "read", availability: "bridge", callerOrigins: BridgeActions.EVERY_SITE });
    }
  }

  /**
   * Describe the shared read of the page's facts about filing a request.
   *
   * :return: The action definition.
   */
  static filingGuideAction() {
    return {
      name: "get_filing_guide",
      description: "Read how to ask a Spanish public body for the files of its minor contracts under the transparency law (Ley 19/2013): who can ask, what the request must include, where to file it, the deadline to answer and what to do without an answer, each with its article, in English and Spanish, and what can be asked for from each contract. Changes nothing. Call it before answering about how or where to file a request.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: BridgeActions.filingGuide,
    };
  }

  /**
   * Describe the shared read that writes the letter for a body and its contracts.
   *
   * :return: The action definition.
   */
  static draftRequestAction() {
    return {
      name: "draft_request",
      description: "Write the request letter, in Spanish, for a public body and its contracts (file numbers, award dates, amounts and official links, exactly as given; never invent one) and what to ask for. It only returns the text: it keeps nothing, sends nothing and changes no page. Never pass the visitor's personal details: the letter has placeholders for them. Returns the draft and how to file it, or ok false with a reason.",
      inputSchema: REQUEST_INPUT,
      execute: BridgeActions.draftRequest,
    };
  }

  /**
   * Read the page's facts about filing a request, and what a request can ask for.
   *
   * :return: The facts in both languages, the items and the links.
   */
  static filingGuide() {
    return {
      how_to_file: FACTS.en,
      how_to_file_es: FACTS.es,
      can_ask_for: ITEM_KEYS.map(key => ({ item: key, en: ITEMS[key].en, es: ITEMS[key].es })),
      page: BridgeActions.PAGE,
      al_limite: PARTNER,
      note: "Pide el expediente only drafts the letter, on its page or with draft_request. It files nothing and is not legal advice.",
    };
  }

  /**
   * Write the letter for a request, with the page's own checks and text.
   *
   * :param args: The body's name, the files and the items.
   * :return: The draft and how to file it, or {ok: false, reason, field}.
   */
  static draftRequest(args) {
    const checked = checkRequest(args);
    if (!checked.ok) return checked;
    return {
      ok: true,
      files: checked.request.files.length,
      items: checked.request.items.map(key => ITEMS[key].en),
      draft: composeDraft(checked.request),
      how_to_file: FACTS.en,
      page: BridgeActions.PAGE,
      note: "The letter is a draft and nothing was sent. The visitor adds their own name, ID number and contact address before filing it; never ask for them.",
    };
  }
}

// The bridge calls the module's registerActions export.
export const registerActions = BridgeActions.registerActions;
