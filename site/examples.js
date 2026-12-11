// The one-click example questions on the home page. Each one is a question the agents can
// answer from the site's data: a test (tests/agentic/examples.test.mjs) looks up every body
// they name and checks that the English ones are also the manifest's sample queries.
// The wording is neutral on purpose: a question about figures, never about wrongdoing.
export const EXAMPLE_QUESTIONS = [
  {
    id: "asturias",
    body: "EQ8350064E",
    en: "Does the Principado de Asturias have many contracts just under the limit?",
    es: "¿Tiene el Principado de Asturias muchos contratos justo por debajo del límite?",
  },
  {
    id: "round-numbers",
    en: "Is the wall at 15,000 euros just a taste for round numbers?",
    es: "¿El muro en 15.000 euros es solo querencia por los números redondos?",
  },
  {
    id: "contracts",
    bodyQuery: "Diputación Provincial de Ourense",
    en: "List the 5 most recent contracts of the Diputación Provincial de Ourense just under the limit, with their official links.",
    es: "Lista los 5 contratos más recientes de la Diputación Provincial de Ourense junto al límite, con sus enlaces oficiales.",
  },
];

/** The second site, on another origin, that turns an answer into a request for the files. */
export const COMPANION_URL = "https://pide-el-expediente.vercel.app/";
