/**
 * Lot L4 : enregistre les réponses réelles de Wikidata pour les tests de la lecture de LOTUS par
 * pages (server/litterature/lotusPages.ts) :
 *
 *   NODE_USE_ENV_PROXY=1 pnpm exec tsx tools/enregistrer-reponses-lotus-pages.ts
 *
 * Appelle le réseau (query.wikidata.org, sans clé) : ne jamais le lancer dans un test. Aucune donnée
 * de Ted, deux taxons publics :
 * - Boswellia sacra (Q133964, 156 énoncés) lu en une seule requête (LIMIT 3000), puis en trois pages
 *   de 60 : le test vérifie que les pages rendent les mêmes énoncés que la requête unique ;
 * - Juniperus communis (Q26325, 257 énoncés, dont un sans référence) en une seule requête : les
 *   tests des pannes (JSON coupé, délai, 502) découpent cette réponse comme le ferait Wikidata.
 */
import fs from "node:fs";
import path from "node:path";
import { lotusQueryForTaxonPage } from "../server/bibliographie/lotus";
import { SPARQL_ENDPOINT } from "../server/utils/sparql";

export const DOSSIER = "server/test-support/litterature/lotus-pages";
export const QID_PAGES = "Q133964";
export const QID_PANNES = "Q26325";
export const PAGES = [
  { qid: QID_PAGES, nom: "unique", offset: 0, limit: 3000 },
  { qid: QID_PAGES, nom: "page-0", offset: 0, limit: 60 },
  { qid: QID_PAGES, nom: "page-60", offset: 60, limit: 60 },
  { qid: QID_PAGES, nom: "page-120", offset: 120, limit: 60 },
  { qid: QID_PANNES, nom: "unique", offset: 0, limit: 3000 },
];

function adresse(requete: string): string {
  const url = new URL(SPARQL_ENDPOINT);
  url.searchParams.set("query", requete.trim());
  url.searchParams.set("format", "json");
  return url.toString();
}

async function main() {
  fs.mkdirSync(DOSSIER, { recursive: true });
  for (const page of PAGES) {
    const demande = adresse(lotusQueryForTaxonPage(page.qid, page));
    const debut = Date.now();
    const reponse = await fetch(demande, {
      headers: { Accept: "application/sparql-results+json", "User-Agent": "perfumum-tests/1.0 (enregistrement)", "Accept-Language": "en" },
    });
    if (reponse.status !== 200) throw new Error(`${page.qid} ${page.nom} : HTTP ${reponse.status}`);
    const corps = (await reponse.json()) as { results: { bindings: unknown[] } };
    const enregistrement = { demande, enregistre_le: new Date().toISOString().slice(0, 10), statut: reponse.status, corps };
    fs.writeFileSync(path.join(DOSSIER, `${page.qid}-${page.nom}.json`), `${JSON.stringify(enregistrement, null, 1)}\n`);
    console.log(page.qid, page.nom, reponse.status, corps.results.bindings.length, "lignes", `${Date.now() - debut} ms`);
    await new Promise(r => setTimeout(r, 2000));
  }
}

if (process.argv[1]?.endsWith("enregistrer-reponses-lotus-pages.ts")) void main();
