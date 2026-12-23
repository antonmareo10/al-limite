/* Pide el expediente — the letter: what a request can ask for, the page's facts about filing it,
   the checks on a request and the letter's text. It reads nothing from the page, so the page
   (request.js) and the action bridge (bridge/bridge-actions.js), which has no page, both use it. */

export const ITEMS = {
  necesidad: { es: "el informe que motiva la necesidad del contrato", en: "the report that justifies the need for the contract" },
  gasto: { es: "la aprobación del gasto", en: "the approval of the expenditure" },
  factura: { es: "la factura", en: "the invoice" },
  completo: { es: "el expediente completo", en: "the complete file" },
};
export const ITEM_KEYS = Object.keys(ITEMS);
// The partner agent site this page's assistant asks, after the visitor agrees.
export const PARTNER = { name: "Al límite", page: "https://al-limite-agent.vercel.app/", network: "https://al-limite-agent.vercel.app/al_limite_guide" };

// What the page tells the visitor about filing the request. The assistant reads the same text.
export const FACTS = {
  es: [
    "Cualquier persona puede pedir a un organismo público la información que tenga (Ley 19/2013, artículo 12) y no tiene que decir para qué la quiere (artículo 17.3).",
    "La solicitud debe incluir tu identidad, la información que pides, una dirección de contacto (mejor electrónica) y, si quieres, el formato (artículo 17.2).",
    "Dónde presentarla: si es un organismo de la Administración General del Estado, en el Portal de la Transparencia (transparencia.gob.es); si es autonómico o local, en su sede electrónica o su portal de transparencia.",
    "Plazo: deben responder en un mes, ampliable a otro más (artículo 20.1). Si no contestan, se entiende denegada (artículo 20.4) y puedes reclamar ante el Consejo de Transparencia y Buen Gobierno o el órgano equivalente de tu comunidad (artículo 24).",
    "Esta página solo redacta el escrito. No envía nada, no guarda nada y no es asesoramiento jurídico.",
  ],
  en: [
    "Anyone can ask a public body for information it holds (Ley 19/2013, article 12) and does not have to say why (article 17.3).",
    "The request must include your identity, the information you ask for, a contact address (preferably electronic) and, if you wish, the format (article 17.2).",
    "Where to file it: for a central government body, on the Transparency Portal (transparencia.gob.es); for a regional or local body, on its own e-office or transparency portal.",
    "Deadline: they must answer within one month, extendable by one more (article 20.1). If they do not answer, it counts as refused (article 20.4) and you can complain to the Consejo de Transparencia y Buen Gobierno or your region's equivalent body (article 24).",
    "This page only drafts the letter. It sends nothing, keeps nothing and is not legal advice.",
  ],
};

const fmtEur = v => new Intl.NumberFormat("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" }).format(v);
const fmtDate = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(s || ""); };

/** The letter, in Spanish, as the body will read it. Placeholders in brackets are for the visitor. */
export function composeDraft({ body, files, items }) {
  const what = (items.length ? items : ["completo"]).map(k => ITEMS[k].es);
  const list = what.length > 1 ? `${what.slice(0, -1).join(", ")} y ${what[what.length - 1]}` : what[0];
  const lines = files.map(f => {
    const bits = [`expediente ${f.file_no}`];
    if (f.awarded) bits.push(`adjudicado el ${fmtDate(f.awarded)}`);
    if (f.amount_eur != null) bits.push(`por ${fmtEur(f.amount_eur)} € sin impuestos`);
    return `- ${bits.join(", ")}${f.official_record ? `\n  ${f.official_record}` : ""}`;
  });
  return [
    `A la atención de: ${body || "[organismo]"}`,
    "",
    "Asunto: solicitud de acceso a información pública sobre contratos menores",
    "",
    "Al amparo de los artículos 12 y 17 de la Ley 19/2013, de 9 de diciembre, de transparencia, acceso a la información pública y buen gobierno, solicito acceso a la siguiente información:",
    "",
    `${list[0].toUpperCase()}${list.slice(1)} de cada uno de estos contratos menores${files.length ? ":" : "."}`,
    ...lines,
    "",
    "Prefiero recibir la información en formato electrónico en la dirección de contacto indicada.",
    "",
    "[Nombre y apellidos]",
    "[DNI o NIE]",
    "[Dirección de contacto, preferentemente electrónica]",
    "[Lugar, fecha y firma]",
  ].join("\n");
}

// What a new request asks for until the visitor or the assistant chooses.
export const DEFAULT_ITEMS = ["necesidad", "gasto", "factura"];

// The input of the two actions that take a request: the page's fill_request (site-actions.js)
// and the bridge's draft_request.
export const REQUEST_INPUT = {
  type: "object",
  additionalProperties: false,
  required: ["body"],
  properties: {
    body: { type: "string", minLength: 1, maxLength: 200, description: "The public body's name, as Al límite or the visitor gave it." },
    files: {
      type: "array",
      maxItems: 25,
      description: "The contracts to ask about.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["file_no"],
        properties: {
          file_no: { type: "string", minLength: 1, maxLength: 60, description: "The file number (expediente)." },
          awarded: { type: "string", minLength: 10, maxLength: 10, description: "Award date, YYYY-MM-DD." },
          amount_eur: { type: "number", minimum: 0, maximum: 1000000000, description: "Amount in euros, without taxes." },
          official_record: { type: "string", maxLength: 1000, description: "The official record link on contrataciondelestado.es." },
        },
      },
    },
    items: {
      type: "array",
      maxItems: 4,
      items: { type: "string", enum: ["necesidad", "gasto", "factura", "completo"] },
      description: "What to ask for from each contract: necesidad (report justifying the need), gasto (approval of the expenditure), factura (invoice), completo (the complete file). Default: the first three.",
    },
  },
};

/**
 * Check a request: the body, the contract files and what to ask for. Changes nothing.
 *
 * :param request: The body's name, the files and the items, as an action receives them.
 * :param defaultItems: What to ask for when the request names no items.
 * :return: {ok: true, request} with the clean request, or {ok: false, reason, field}.
 */
// Line breaks and other control characters would let a caller add free text or a second link
// to the letter, so names and file numbers must be one line.
const CONTROL = /[\u0000-\u001f\u007f]/;

export function checkRequest({ body, files = [], items }, defaultItems = DEFAULT_ITEMS) {
  const name = String(body || "").trim();
  if (!name) return { ok: false, reason: "Give the public body's name.", field: "body" };
  if (name.length > 200) return { ok: false, reason: "The body's name is too long.", field: "body" };
  if (CONTROL.test(name)) return { ok: false, reason: "The body's name must be one line of text.", field: "body" };
  const clean = [];
  for (const f of files) {
    const fileNo = String(f.file_no || "").trim();
    if (!fileNo || fileNo.length > 60 || CONTROL.test(fileNo)) return { ok: false, reason: "Each contract needs its file number (expediente), one line of up to 60 characters.", field: "files" };
    if (f.official_record && !/^https:\/\/contrataciondelestado\.es\/\S*$/.test(f.official_record)) {
      return { ok: false, reason: "Official record links must point to contrataciondelestado.es.", field: "files" };
    }
    if (f.awarded && !/^\d{4}-\d{2}-\d{2}$/.test(f.awarded)) return { ok: false, reason: "Award dates must be YYYY-MM-DD.", field: "files" };
    clean.push({
      file_no: fileNo,
      ...(f.awarded ? { awarded: f.awarded } : {}),
      ...(typeof f.amount_eur === "number" ? { amount_eur: f.amount_eur } : {}),
      ...(f.official_record ? { official_record: f.official_record } : {}),
    });
  }
  const chosen = items && items.length ? items : defaultItems;
  if (chosen.some(k => !ITEM_KEYS.includes(k))) return { ok: false, reason: `Items must be among: ${ITEM_KEYS.join(", ")}.`, field: "items" };
  return { ok: true, request: { body: name, files: clean, items: [...new Set(chosen)] } };
}
