// Registers the page's operations with the agent runtime (agent-manifest.json → actions.module).
// Only the names in actions.agentTools become model tools, called website_<name>.
import { REQUEST_INPUT } from "./letter.js";
import { App, PARTNER } from "./request.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getRequestAction());
    actions.register(SiteActions.fillRequestAction());
  }

  static getRequestAction() {
    return {
      name: "get_request",
      description: "Read the request on this page: the body, the contract files, what it asks for, the letter's draft, how and where to file it, and the link to Al límite. Call it before answering about the request or how to file it, and again in each turn that needs it.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => ({ ...App.page.getState(), al_limite: PARTNER }),
    };
  }

  static fillRequestAction() {
    return {
      name: "fill_request",
      description: "Fill in the request on this page: the body, its contracts (file numbers, award dates, amounts and official links, exactly as Al límite gave them) and what to ask for. It replaces the form and redraws the letter; the visitor can still edit both. Call it only when the visitor asks for a request. Never pass the visitor's personal details. Returns the new draft, or ok false with a reason.",
      effect: "write",
      inputSchema: REQUEST_INPUT,
      execute: args => App.page.fill(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
