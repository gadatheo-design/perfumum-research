/**
 * Lot X1, parcours 2 : le jeu d'essai des noms. Tout est inventé, aucune note de Ted : A (matière) est
 * rattachée à ESPECE ; deux préparations de catégories différentes ; COMMUNE est sur les deux fiches, SEULE
 * sur A sans source ; PUBLIC et CACHE portent la même graphie han, CACHE n'est pas public ; le jeu local
 * (`formesPrivees`) n'existe que dans un fichier temporaire du test.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { withMysqlConnection } from "../db/mysqlPool";

const BASE = 9_819_000;
export const JETON_P2 = "parcours2";
export const P2 = {
  ESPECE: BASE + 1,
  A: BASE + 2,
  SOLA: BASE + 3,
  MASQUEE: BASE + 4,
  COMMUNE: BASE + 11,
  SEULE: BASE + 12,
  HUILE: BASE + 21,
  TEINTURE: BASE + 22,
  ARTICLE: BASE + 31,
  PUBLIC: BASE + 41,
  CACHE: BASE + 42,
} as const;
/** Vingt-deux molécules de même nom : de quoi plafonner un groupe. */
const PLAFOND = Array.from({ length: 22 }, (_, i) => BASE + 100 + i);

export const HAN = "虛構木香";
export const ARABE = "عود خيالي";
export const HAN_ABSENT = "無此名";
export const GENRE = "Lignaria";
export const RAISON = `raison inventée du rattachement ${JETON_P2}`;
export const SECRET = `texte non public ${JETON_P2}`;
export const nomP2 = { a: `Résine d'essai ${JETON_P2}`, espece: `Arbre d'essai ${JETON_P2}`, commune: `Fictol ${JETON_P2}`, huile: `Huile d'essai ${JETON_P2}` };

/** Une même graphie, deux langues : deux lignes. La dernière n'a pas de cible. */
export const HAN_PRIVE = "幻香木";
export const formesPrivees = [
  { graphie: HAN_PRIVE, ecriture: "han", langue: "chinois classique", translitteration: "huànxiāngmù", sens: "bois inventé", traduction: { texte: "le bois inventé", auteur: "essai", statut: "de travail" }, source: { type: "livre", reference: "Livre inventé", lieu: "Ville inventée", periode: "XIe siècle" }, cible: { type: "plante", id: P2.A }, statut: "proposée" },
  { graphie: HAN_PRIVE, ecriture: "han", langue: "japonais", source: { type: "livre", reference: "Autre livre inventé" }, cible: { type: "plante", id: P2.A }, statut: "établie" },
  { graphie: `${ARABE} ٢`, langue: "arabe", cible: null, statut: "de travail" },
];
export function ecrireLeJeuLocal(contenu: string = JSON.stringify(formesPrivees)): { chemin: string; retirer: () => void } {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), "perfumum-jeu-local-"));
  const chemin = path.join(dossier, "essai.json");
  fs.writeFileSync(chemin, contenu);
  return { chemin, retirer: () => fs.rmSync(dossier, { recursive: true, force: true }) };
}

const ecrire = async (requetes: Array<[string, unknown[]]>) =>
  withMysqlConnection(async c => {
    for (const [sql, params] of requetes) await c.query(sql, params);
  });

export const retirerLesNoms = () =>
  ecrire(
    (
      [
        ["rapprochements_proposes", "objet_id"],
        ["enonces", "id"],
        ["bibliography_entity_links", "entity_id"],
        ["bibliography_entries", "id"],
        ["plante_rattachements", "plant_id"],
        ["plant_molecules", "plant_id"],
        ["plantes_masquees", "plant_id"],
        ["raw_materials", "id"],
        ["molecules", "id"],
        ["plants", "id"],
      ] as const
    ).map(([table, colonne]) => [`DELETE FROM ${table} WHERE ${colonne} BETWEEN ? AND ?`, [BASE, BASE + 999]])
  );

export async function installerLesNoms(): Promise<void> {
  await retirerLesNoms();
  const pont = (e: number, champ: string, type: string, cible: number, libelle: string) => ["enonces", e, champ, type, cible, `${JETON_P2}-${e}-${champ}`, libelle, "essai", "Acceptée"];
  await ecrire([
    ["INSERT INTO plants (id, name, latin_name, synonyms, category, nature) VALUES ?", [[
      [P2.ESPECE, nomP2.espece, `${GENRE} ficta`, JSON.stringify([`${GENRE} inventa "Mill."`, "Lígnum ḟictum"]), "autre", "espèce"],
      [P2.A, nomP2.a, `${GENRE} ficta`, JSON.stringify([`${GENRE} dubia`]), "autre", "matière"],
      [P2.SOLA, `${GENRE} sola`, `${GENRE} sola`, null, "autre", "espèce"],
      [P2.MASQUEE, `${GENRE} cachée`, null, null, "autre", "espèce"],
    ]]],
    ["INSERT INTO plantes_masquees (plant_id, raison, origine) VALUES (?, 'essai', 'test')", [P2.MASQUEE]],
    ["INSERT INTO plante_rattachements (plant_id, espece_id, type, raison, origine) VALUES (?, ?, 'matiere_de', ?, 'essai-origine')", [P2.A, P2.ESPECE, RAISON]],
    ["INSERT INTO raw_materials (id, material_id, name, latin_name, category, plant_id, plant_part, origin_country) VALUES ?", [[
      [P2.HUILE, `${JETON_P2}-1`, nomP2.huile, `${GENRE} ficta`, "huile_essentielle", P2.A, "bois", "Pays inventé"],
      [P2.TEINTURE, `${JETON_P2}-2`, `Teinture de ${GENRE} ${JETON_P2}`, null, "teinture", P2.A, null, null],
    ]]],
    ["INSERT INTO molecules (id, name, name_en, pubchem_synonyms) VALUES ?", [[
      [P2.COMMUNE, nomP2.commune, `Invented Fictol ${JETON_P2}`, JSON.stringify([`α-fictol ${JETON_P2}`, "FICTOLUM"])],
      [P2.SEULE, `Solitol ${JETON_P2}`, null, null],
      ...PLAFOND.map((id, i) => [id, `Plafonnol ${i + 1}`, null, null]),
    ]]],
    ["INSERT INTO plant_molecules (plant_id, molecule_id, source, provenance) VALUES ?", [[
      [P2.ESPECE, P2.COMMUNE, "LOTUS", "L"],
      [P2.A, P2.COMMUNE, "LOTUS", "L"],
      [P2.A, P2.SEULE, null, "B"],
    ]]],
    ["INSERT INTO bibliography_entries (id, entry_key, title, authors, year, journal) VALUES (?, ?, ?, 'Durand, A.', 2011, 'Revue')", [P2.ARTICLE, `${JETON_P2}-a`, `Article d'essai ${JETON_P2}`]],
    ["INSERT INTO bibliography_entity_links (bibliography_id, entity_type, entity_id, provenance) VALUES (?, 'plant', ?, 'B')", [P2.ARTICLE, P2.A]],
    ["INSERT INTO enonces (id, cle, assertion, sujet, predicat, objet, statut, methode, publique) VALUES ?", [[
      [P2.PUBLIC, `corpus-${JETON_P2}#E1`, `Affirmation inventée ${JETON_P2}`, HAN, "se dit aussi", ARABE, "Candidate", "saisie", 1],
      [P2.CACHE, `corpus-${JETON_P2}#E2`, `${HAN} ${SECRET}`, HAN, "reste", SECRET, "Candidate", "saisie", 0],
    ]]],
    ["INSERT INTO rapprochements_proposes (objet_table, objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, statut) VALUES ?", [[
      pont(P2.PUBLIC, "sujet", "Taxon", P2.A, nomP2.a),
      pont(P2.PUBLIC, "objet", "Taxon", P2.ESPECE, nomP2.espece),
      pont(P2.CACHE, "sujet", "Taxon", P2.A, nomP2.a),
    ]]],
  ]);
}
