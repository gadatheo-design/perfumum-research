/**
 * Lot X1 : le jeu d'essai des noms, du dossier et des axes, pour les tests sur base
 * (lot-x1-noms-base.test.ts) et dans Chromium (explorateur-garde-fou.test.ts). Noms inventés.
 *
 *   - ESP, une espèce, et RES, une matière qui en est tirée : trois lignes « LOTUS » identiques, une à elle ;
 *   - AUT déclare le nom latin d'ESP parmi ses synonymes ; TER est déclarée par RES ; CACHEE, masquée, aussi ;
 *   - ART est rangé sous AX1 par un lien, et sa référence au même DOI porte deux thèmes d'AX1 et un d'AX2.
 */
import { withMysqlConnection } from "../db/mysqlPool";

export const ID = 9_840_000;
export const [ESP, RES, AUT, TER, CACHEE] = [1, 2, 3, 4, 5].map(n => ID + n);
export const M = (n: number) => ID + 100 + n;
export const [ART, ART2] = [ID + 201, ID + 202];
export const [PUBLIC, NON_PUBLIC] = [ID + 301, ID + 302];
export const [AX1, AX2] = [ID + 401, ID + 402];
export const TH = (n: number) => ID + 410 + n;
export const [PREP, INGREDIENT, METHODE, RECETTE, LOT] = [501, 502, 503, 504, 505].map(n => ID + n);
export const ARABE = "زوربال";

export const sql = async (requete: string, params: unknown[] = []): Promise<any[]> => withMysqlConnection(async conn => (await conn.query(requete, params))[0] as any[]);

/** Retire tout ce que le jeu pose, et rien d'autre : une plage d'identifiants qui lui est réservée. */
export async function retirerLesNoms() {
  for (const [table, colonne] of [
    ["rapprochements_proposes", "id"], ["enonce_entree_liens", "enonce_id"], ["enonces", "id"], ["litterature_liens", "lot_id"], ["litterature_lots", "id"],
    ["bibliography_axis_links", "bibliography_id"], ["v3_references", "id"], ["theme_axe", "thematic_axis_id"], ["thematic_axes", "id"], ["research_axes", "id"],
    ["recette_raw_materials", "recette_id"], ["recettes", "id"], ["raw_materials", "id"], ["extraction_methods", "id"], ["plante_rattachements", "plant_id"],
    ["plant_molecules", "plant_id"], ["plantes_masquees", "plant_id"], ["bibliography_entries", "id"], ["molecules", "id"], ["plants", "id"],
  ])
    await sql(`DELETE FROM ${table} WHERE ${colonne} BETWEEN ? AND ?`, [ID, ID + 999]);
}

/** Une ligne ; les colonnes obligatoires d'une table lourde sont lues dans le schéma, avec une valeur d'essai. */
async function poser(table: string, valeurs: Record<string, unknown>) {
  const colonnes = await sql(`SHOW COLUMNS FROM ${table}`);
  for (const c of colonnes) {
    if (c.Null === "YES" || c.Default !== null || /auto_increment|GENERATED/i.test(c.Extra) || c.Field in valeurs) continue;
    const type = String(c.Type);
    valeurs[c.Field] = type.startsWith("enum") ? type.match(/'([^']+)'/)![1] : /int|decimal|float|double/.test(type) ? 0 : type === "json" ? "[]" : /date|time/.test(type) ? "2026-01-01" : `zorb-${valeurs.id ?? 0}`;
  }
  await sql(`INSERT INTO ${table} SET ?`, [valeurs]);
}

/** Pose le jeu d'essai ; ce qu'une passe interrompue aurait laissé est retiré d'abord. */
export async function installerLesNoms() {
  await retirerLesNoms();
  for (const [id, name, latin, nature, qid, synonyms, plus] of [
    [ESP, "Zorbal des collines", "Zorbalia fictiva Aut.", "espèce", "Q990001", [], {}],
    [RES, `Résine de zorbal ${ARABE}`, "Zorbalia fictiva", "matière", null, ["Zorbalia tertia Bot."], { material_type: "resine_brute", plant_part: "resine", origin: "Pays inventé" }],
    [AUT, "Zorbal des sables", "Zorbalia altera", "espèce", "Q990003", ["Zorbalia fictiva (L.) Autre"], {}],
    [TER, "Zorbal du soir", "Zorbalia tertia", "espèce", null, [], {}],
    [CACHEE, "Zorbal caché", "Zorbalia fictiva", "espèce", null, [], {}],
  ] as const)
    await poser("plants", { id, name, latin_name: latin, nature, wikidata_qid: qid, synonyms: JSON.stringify(synonyms), ...plus });
  await sql("INSERT INTO plantes_masquees (plant_id, raison, origine) VALUES (?, 'essai', 'test')", [CACHEE]);
  await sql("INSERT INTO plante_rattachements (plant_id, espece_id, type, raison, origine) VALUES (?, ?, 'matiere_de', 'même binôme', 'test')", [RES, ESP]);
  for (const n of [1, 2, 3, 4]) await poser("molecules", { id: M(n), name: `Zorbalone ${n}`, name_en: n === 1 ? "Zorbalone one" : null, pubchem_synonyms: n === 1 ? JSON.stringify(['Zorb "alpha" 7', "ZB-1"]) : null });
  await sql("INSERT INTO plant_molecules (plant_id, molecule_id, provenance, source) VALUES ?", [
    [...[1, 2, 3].flatMap(n => [[ESP, M(n), "B", "LOTUS (Wikidata)"], [RES, M(n), "B", "LOTUS (Wikidata)"]]), [RES, M(4), "B", null], [AUT, M(1), "B", "LOTUS (Wikidata)"], [AUT, M(2), "B", "KNApSAcK"]],
  ]);
  await poser("extraction_methods", { id: METHODE, name: "Distillation inventée" });
  await poser("raw_materials", { id: PREP, name: "Huile de zorbal", category: "huile_essentielle", plant_id: RES, origin_country: "Pays inventé", extraction_method_id: METHODE });
  await poser("raw_materials", { id: INGREDIENT, name: "Zorbalone 1", category: "molecule_isolee" });
  await poser("recettes", { id: RECETTE, name: "Recette au zorbal" });
  await poser("recette_raw_materials", { recette_id: RECETTE, raw_material_id: PREP });

  await poser("bibliography_entries", { id: ART, entry_key: "zorb-1", title: "Étude inventée", year: 2001, doi: "10.9999/zorb.1" });
  await poser("bibliography_entries", { id: ART2, entry_key: "zorb-2", title: "Autre étude inventée", year: 2002, doi: "10.9999/zorb.10" });
  await sql("INSERT INTO litterature_lots (id, nature, etat) VALUES (?, 'test-x1', 'fini')", [LOT]);
  await sql("INSERT INTO litterature_liens (entite_type, entite_id, entite_id2, bibliography_entry_id, methode, source, relation, statut, plant_id, molecule_id, lot_id) VALUES ?", [
    [ESP, AUT].map(p => ["couple", p, M(1), ART, "A", "LOTUS", "rapporte la présence", "automatique", p, M(1), LOT]),
  ]);
  for (const [id, code] of [[AX1, "AX91"], [AX2, "AX92"]] as const) await poser("research_axes", { id, axis_code: code, code, name: `Axe ${code}`, emoji: "•", color: "#000" });
  for (const [n, code, axe] of [[1, "Z1", AX1], [2, "Z2", AX1], [3, "Z3", AX2]] as const) {
    await poser("thematic_axes", { id: TH(n), axis_code: code, name: `Thème ${code}` });
    await sql("INSERT INTO theme_axe (thematic_axis_id, research_axis_id) VALUES (?, ?)", [TH(n), axe]);
  }
  await sql("INSERT INTO bibliography_axis_links (bibliography_id, axis_id) VALUES (?, ?)", [ART, AX1]);
  await poser("v3_references", { id: ID + 601, entry_key: "zorb-v3", doi: "https://doi.org/10.9999/ZORB.1", axis_primary_id: TH(1), axis_primary_code: "Z1", axes_secondary: JSON.stringify(["Z2", "Z3"]) });

  for (const [id, publique] of [[PUBLIC, 1], [NON_PUBLIC, 0]] as const)
    await sql("INSERT INTO enonces (id, cle, assertion, sujet, predicat, objet, statut, methode, publique) VALUES (?, ?, ?, ?, 'porte', ?, 'Canonique', 'saisie', ?)", [id, `zorb#${id}`, `Le zorbal fume ${publique ? "au grand jour" : "en secret"}.`, `encens de zorbal ${publique ? "public" : "secret"}`, "zorbalone", publique]);
  const pont = (n: number, e: number, champ: string, type: string, cible: number) => [ID + 700 + n, "enonces", e, champ, type, cible, `zorb-${n}`, "zorbal", "essai", "Acceptée"];
  await sql("INSERT INTO rapprochements_proposes (id, objet_table, objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, statut) VALUES ?", [
    [pont(1, PUBLIC, "sujet", "Taxon", RES), pont(2, PUBLIC, "objet", "Molécule", M(1)), pont(3, PUBLIC, "contexte", "Axe", AX1), pont(4, PUBLIC, "contexte", "Thème", TH(1)), pont(5, NON_PUBLIC, "sujet", "Taxon", RES)],
  ]);
  await sql("INSERT INTO enonce_entree_liens (enonce_id, bibliography_entry_id) VALUES (?, ?)", [PUBLIC, ART]);
}
