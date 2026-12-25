/**
 * Lot X1, parcours 1 : le jeu d'essai de « je bifurque, je reviens, je retrouve ma sélection ». Noms et
 * énoncés inventés, aucune note de Ted. Il a la forme du cas décrit dans la consigne, pas ses valeurs :
 *
 *   - ESPECE (espèce) et A (matière, rattachée à elle) partagent des lignes « LOTUS » ;
 *   - B1 et B2, deux autres matières ; COMMUNE est dans A, B1 et B2 ; SUIVIE dans A (LOTUS) et B1 (une
 *     analyse, 3,2 %), pas dans B2 ; SEULE dans A seulement ; ENTRANTE dans A et B2, pas dans B1 ;
 *   - NOTICE est reliée au couple ESPECE–SUIVIE, et à aucun couple de matière ;
 *   - A_VERIFIER vise A et le lieu-période ; CANDIDAT vise B2 (accepté), B1 (proposé) et le même
 *     lieu-période ; CACHE, non public, vise A et le lieu-période.
 */
import { withMysqlConnection } from "../db/mysqlPool";

const BASE = 9_818_000;
export const JETON_P1 = "parcours1";
export const P1 = {
  ESPECE: BASE + 1,
  A: BASE + 2,
  B1: BASE + 3,
  B2: BASE + 4,
  MASQUEE: BASE + 5,
  COMMUNE: BASE + 11,
  SUIVIE: BASE + 12,
  SEULE: BASE + 13,
  ENTRANTE: BASE + 14,
  PROPOSEE: BASE + 15,
  NOTICE: BASE + 21,
  LOT: BASE + 30,
  A_VERIFIER: BASE + 41,
  CANDIDAT: BASE + 42,
  CACHE: BASE + 43,
  LIEU: BASE + 50,
} as const;
/** Le même, dont aucun énoncé public ne parle : son nom ne se dit pas à un visiteur. */
export const LIEU_CACHE = BASE + 51;
const PONT = (n: number) => BASE + 60 + n;
export const nomDe = {
  espece: `Arbre ${JETON_P1}`,
  a: `Résine A ${JETON_P1}`,
  b1: `Résine B un ${JETON_P1}`,
  b2: `Résine B deux ${JETON_P1}`,
  suivie: `Terpène suivi ${JETON_P1}`,
  lieu: `Vallée ${JETON_P1}`,
};

const ecrire = async (requetes: Array<[string, unknown[]]>) =>
  withMysqlConnection(async c => {
    for (const [sql, params] of requetes) await c.query(sql, params);
  });

export const retirerLeParcours = () =>
  ecrire(
    (
      [
        ["rapprochements_proposes", "id"],
        ["enonces", "id"],
        ["litterature_liens", "lot_id"],
        ["litterature_lots", "id"],
        ["lieux_periodes", "id"],
        ["plante_rattachements", "plant_id"],
        ["plant_molecules", "plant_id"],
        ["plantes_masquees", "plant_id"],
        ["bibliography_entries", "id"],
        ["molecules", "id"],
        ["plants", "id"],
      ] as const
    ).map(([table, colonne]) => [`DELETE FROM ${table} WHERE ${colonne} BETWEEN ? AND ?`, [BASE, BASE + 999]])
  );

export async function installerLeParcours(): Promise<void> {
  await retirerLeParcours();
  const enonce = (id: number, statut: string, publique: 0 | 1, sujet: string) => [id, `corpus-${JETON_P1}#E${id - BASE - 40}`, `Affirmation inventée ${id - BASE - 40} ${JETON_P1}`, sujet, "vient de", `une vallée ${JETON_P1}`, statut, "Tertiaire", "Moyenne", "saisie", publique];
  const pont = (n: number, e: number, champ: string, type: string, cible: number, statut: string, libelle: string) => [PONT(n), "enonces", e, champ, type, cible, `${JETON_P1}-${n}`, libelle, "essai", statut];
  await ecrire([
    ["INSERT INTO plants (id, name, latin_name, category, nature, material_type) VALUES ?", [[
      [P1.ESPECE, nomDe.espece, `Arbor ${JETON_P1}`, "autre", "espèce", null],
      [P1.A, nomDe.a, `Arbor ${JETON_P1}`, "autre", "matière", "resine_brute"],
      [P1.B1, nomDe.b1, null, "autre", "matière", "resine_brute"],
      [P1.B2, nomDe.b2, null, "autre", "matière", "oleoresine"],
      [P1.MASQUEE, `Résine cachée ${JETON_P1}`, null, "autre", "matière", null],
    ]]],
    ["INSERT INTO plantes_masquees (plant_id, raison, origine) VALUES (?, 'essai', 'test')", [P1.MASQUEE]],
    ["INSERT INTO plante_rattachements (plant_id, espece_id, type, origine) VALUES (?, ?, 'matiere_de', 'test')", [P1.A, P1.ESPECE]],
    ["INSERT INTO molecules (id, name) VALUES ?", [[
      [P1.COMMUNE, `Composé commun ${JETON_P1}`],
      [P1.SUIVIE, nomDe.suivie],
      [P1.SEULE, `Composé seul ${JETON_P1}`],
      [P1.ENTRANTE, `Composé entrant ${JETON_P1}`],
      [P1.PROPOSEE, `Composé proposé ${JETON_P1}`],
    ]]],
    ["INSERT INTO plant_molecules (plant_id, molecule_id, source, percentage_typical, provenance) VALUES ?", [[
      [P1.ESPECE, P1.SUIVIE, "LOTUS", null, "L"],
      [P1.ESPECE, P1.SEULE, "LOTUS", null, "L"],
      [P1.A, P1.COMMUNE, "LOTUS", null, "L"],
      [P1.A, P1.SUIVIE, "LOTUS", null, "L"],
      [P1.A, P1.SEULE, "LOTUS", null, "L"],
      [P1.A, P1.ENTRANTE, "LOTUS", null, "L"],
      [P1.A, P1.PROPOSEE, "essai", null, "P"],
      [P1.B1, P1.COMMUNE, "Analyse inventée", 1.5, "B"],
      [P1.B1, P1.SUIVIE, "Analyse inventée", 3.2, "B"],
      [P1.B1, P1.PROPOSEE, "essai", null, "B"],
      [P1.B2, P1.COMMUNE, "Analyse inventée", 2, "B"],
      [P1.B2, P1.ENTRANTE, "Analyse inventée", 4, "B"],
    ]]],
    ["UPDATE plant_molecules SET role = 'fumée' WHERE plant_id = ? AND molecule_id = ?", [P1.B1, P1.PROPOSEE]],
    ["INSERT INTO bibliography_entries (id, entry_key, title, authors, year, journal) VALUES (?, ?, ?, 'Durand, A.', 2011, 'Revue')", [P1.NOTICE, `${JETON_P1}-n`, `Notice du couple ${JETON_P1}`]],
    ["INSERT INTO litterature_lots (id, nature, etat) VALUES (?, 'test-parcours1', 'fini')", [P1.LOT]],
    [
      `INSERT INTO litterature_liens (entite_type, entite_id, entite_id2, bibliography_entry_id, methode, source, relation, statut, plant_id, molecule_id, lot_id)
       VALUES ('couple', ?, ?, ?, 'A', 'LOTUS', 'rapporte la présence', 'automatique', ?, ?, ?)`,
      [P1.ESPECE, P1.SUIVIE, P1.NOTICE, P1.ESPECE, P1.SUIVIE, P1.LOT],
    ],
    ["INSERT INTO lieux_periodes (id, cle, nom) VALUES ?", [[[P1.LIEU, `${JETON_P1}-lieu`, nomDe.lieu], [LIEU_CACHE, `${JETON_P1}-cache`, `Vallée cachée ${JETON_P1}`]]]],
    ["INSERT INTO enonces (id, cle, assertion, sujet, predicat, objet, statut, niveau_preuve, confiance, methode, publique) VALUES ?", [[
      enonce(P1.A_VERIFIER, "À vérifier", 1, `une résine ${JETON_P1}`),
      enonce(P1.CANDIDAT, "Candidate", 1, `une oléorésine ${JETON_P1}`),
      enonce(P1.CACHE, "Candidate", 0, `un secret ${JETON_P1}`),
    ]]],
    ["INSERT INTO rapprochements_proposes (id, objet_table, objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, statut) VALUES ?", [[
      pont(1, P1.A_VERIFIER, "sujet", "Taxon", P1.A, "Acceptée", nomDe.a),
      pont(2, P1.A_VERIFIER, "objet", "Lieu-période", P1.LIEU, "Acceptée", nomDe.lieu),
      pont(3, P1.CANDIDAT, "sujet", "Taxon", P1.B2, "Acceptée", nomDe.b2),
      pont(4, P1.CANDIDAT, "sujet", "Taxon", P1.B1, "Candidate", nomDe.b1),
      pont(5, P1.CANDIDAT, "objet", "Lieu-période", P1.LIEU, "Acceptée", nomDe.lieu),
      pont(6, P1.CACHE, "sujet", "Taxon", P1.A, "Acceptée", nomDe.a),
      pont(7, P1.CACHE, "objet", "Lieu-période", P1.LIEU, "Acceptée", nomDe.lieu),
      pont(8, P1.CACHE, "contexte", "Lieu-période", LIEU_CACHE, "Acceptée", `Vallée cachée ${JETON_P1}`),
    ]]],
  ]);
}
