/**
 * Lot X1, parcours 3 : le jeu d'essai des mots. Les identifiants sont ceux que le corpus nomme
 * (research/mots/mots.json) ; les lignes sont inventées le temps d'une suite, puis retirées. Une fiche déjà en
 * base sous l'un d'eux arrête la suite : rien n'est écrasé.
 */
import { withMysqlConnection } from "../db/mysqlPool";

const BASE = 9_829_000;
export const JETON_P3 = "parcours3";
export const P3 = {
  PEGANUM: 2280002,
  /** L'arbre, sans mot ; sa résine en a dix. */
  BOSWELLIA: 3030020,
  OLIBAN: 150008,
  AQUILARIA: 3030011,
  /** La matière dont la préparation 120183 est issue. */
  AGAR: 210038,
  OUD: 120183,
  PAPOUASIE: BASE + 1,
  LOUDON: BASE + 2,
  /** Son nom la range après soixante-dix « goudron » : lue avant la coupe, elle vient quand même d'abord. */
  ZESTE: BASE + 11,
  CACHE: BASE + 41,
} as const;
/** Soixante-dix molécules qui ne portent « oud » que dans un mot plus long. */
export const LONGUES = Array.from({ length: 70 }, (_, i) => BASE + 100 + i);
export const SECRET_P3 = `texte non public ${JETON_P3}`;
export const nomP3 = { peganum: "Peganum harmala", boswellia: "Boswellia sacra", oliban: "Oliban (Encens)", aquilaria: "Aquilaria malaccensis", agar: "Aquilaria", oud: "Oud (Agarwood)" };

const PLANTES = [P3.PEGANUM, P3.BOSWELLIA, P3.OLIBAN, P3.AQUILARIA, P3.AGAR];
let installe = false;

const executer = (requetes: Array<[string, unknown[]]>) =>
  withMysqlConnection(async c => {
    for (const [sql, params] of requetes) await c.query(sql, params);
  });

export async function retirerLesMots(): Promise<void> {
  if (!installe) return;
  await executer([
    ["DELETE FROM enonces WHERE id = ?", [P3.CACHE]],
    ["DELETE FROM plante_rattachements WHERE plant_id IN (?)", [PLANTES]],
    ["DELETE FROM plantes_masquees WHERE plant_id IN (?)", [PLANTES]],
    ["DELETE FROM raw_materials WHERE id = ?", [P3.OUD]],
    ["DELETE FROM molecules WHERE id BETWEEN ? AND ?", [BASE, BASE + 999]],
    ["DELETE FROM plants WHERE id IN (?) OR id BETWEEN ? AND ?", [PLANTES, BASE, BASE + 999]],
  ]);
  installe = false;
}

export async function installerLesMots(): Promise<void> {
  const deja = await withMysqlConnection(async c => {
    const [p] = await c.query("SELECT id FROM plants WHERE id IN (?)", [PLANTES]);
    const [m] = await c.query("SELECT id FROM raw_materials WHERE id = ?", [P3.OUD]);
    return [...(p as unknown[]), ...(m as unknown[])];
  });
  if (deja.length) throw new Error(`Base de test : fiches du corpus déjà présentes (${JSON.stringify(deja)}). La recharger : pnpm test:db:load.`);
  installe = true;
  await executer([
    ["INSERT INTO plants (id, name, latin_name, category, nature) VALUES ?", [[
      [P3.PEGANUM, nomP3.peganum, "Peganum harmala L.", "autre", "espèce"],
      [P3.BOSWELLIA, nomP3.boswellia, "Boswellia sacra Flück.", "autre", "espèce"],
      [P3.OLIBAN, nomP3.oliban, null, "autre", "matière"],
      [P3.AQUILARIA, nomP3.aquilaria, null, "autre", "espèce"],
      [P3.AGAR, nomP3.agar, null, "autre", "matière"],
      [P3.PAPOUASIE, "Oud de Papouasie", null, "autre", "matière"],
      [P3.LOUDON, "Fictia loudonii Loudon", null, "autre", "espèce"],
    ]]],
    ["INSERT INTO plante_rattachements (plant_id, espece_id, type, raison, origine) VALUES ?", [[
      [P3.OLIBAN, P3.BOSWELLIA, "matiere_de", `essai ${JETON_P3}`, JETON_P3],
      [P3.AGAR, P3.AQUILARIA, "matiere_de", `essai ${JETON_P3}`, JETON_P3],
    ]]],
    ["INSERT INTO raw_materials (id, material_id, name, category, plant_id) VALUES (?, ?, ?, 'huile_essentielle', ?)", [P3.OUD, `${JETON_P3}-1`, nomP3.oud, P3.AGAR]],
    ["INSERT INTO molecules (id, name, pubchem_synonyms) VALUES ?", [[...LONGUES.map((id, i) => [id, `Goudronol ${i + 1}`, null]), [P3.ZESTE, "Zestol", JSON.stringify(["goudronal", "note oud"])]]]],
    ["INSERT INTO enonces (id, cle, assertion, sujet, predicat, objet, statut, methode, publique) VALUES ?", [[[P3.CACHE, `corpus-${JETON_P3}#E1`, `oud, ${SECRET_P3}`, "oud", "reste", SECRET_P3, "Candidate", "saisie", 0]]]],
  ]);
}

export const masquer = (id: number) => executer([["INSERT INTO plantes_masquees (plant_id, raison, origine) VALUES (?, 'essai', 'test')", [id]]]);
export const demasquer = (id: number) => executer([["DELETE FROM plantes_masquees WHERE plant_id = ?", [id]]]);
