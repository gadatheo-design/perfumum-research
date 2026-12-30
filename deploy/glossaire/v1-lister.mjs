#!/usr/bin/env node
/**
 * Lot V1, étape 1 : la liste des termes à décider. Lecture seule.
 *
 *   node deploy/glossaire/v1-lister.mjs > /tmp/v1-decisions.tsv
 *   node deploy/glossaire/v1-lister.mjs --sans-definitions     → le même fichier, sans le début des définitions
 *
 * Une ligne par terme de glossary, glossary_terms et perfumum_glossary. `termes` (notes de Ted) n'y est
 * pas. Le fichier ne va jamais dans le dépôt, qui est public. Un tableur l'ouvre ; docs/RAPPORT-LOT-V1.md dit comment remplir chaque colonne.
 */
import { lancer, ouvrir } from "../nettoyage/commun.mjs";
import { COLONNES, ecrireTsv, empreinte, proposer } from "./commun.mjs";

const REQUETES = {
  glossary: "SELECT id, term AS terme, definition, category AS categorie FROM glossary ORDER BY id",
  glossary_terms: "SELECT id, term AS terme, definition, category AS categorie FROM glossary_terms ORDER BY id",
  perfumum_glossary: "SELECT id, term AS terme, definition_fr AS definition, category AS categorie FROM perfumum_glossary ORDER BY id",
};

/** Les termes des trois glossaires, chacun avec l'empreinte de ce que Ted va lire. */
export async function lireLesTermes(conn) {
  const termes = [];
  for (const [table, sql] of Object.entries(REQUETES)) {
    const [lignes] = await conn.query(sql);
    for (const l of lignes) {
      termes.push({ origine: `${table}:${l.id}`, terme: l.terme, definition: l.definition || null, categorie: l.categorie || null, empreinte: empreinte(l.terme, l.definition || null, l.categorie || null) });
    }
  }
  return termes;
}

export const executer = async conn => proposer(await lireLesTermes(conn));

lancer(import.meta.url, async () => {
  const conn = await ouvrir();
  try {
    const sans = process.argv.includes("--sans-definitions");
    const lignes = (await executer(conn)).map(l => (sans ? { ...l, debut_definition: "" } : l));
    process.stdout.write(ecrireTsv(lignes, COLONNES));
    console.error(`${lignes.length} termes, dont ${lignes.filter(l => l.doubles).length} présents plusieurs fois.`);
  } finally {
    await conn.end();
  }
});
