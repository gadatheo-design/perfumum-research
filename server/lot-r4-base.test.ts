/**
 * Lot R4 : le portrait aux cinq échelles (figures.portrait), sur la base de test peuplée de données
 * synthétiques (noms inventés, aucune note de Ted).
 *
 * Le jeu d'essai :
 *   - une espèce (P1) avec deux matières rattachées (P2, P3), une variété (P4) et une variété
 *     masquée (P5) ; P2 est aussi « une matière avec son espèce » ;
 *   - des marques dans chaque couronne de P1 : molécules B, L, V et P avec trois articles dont un
 *     masqué (F3), un gène, une matière première, un chimiotype, une recette par la matière, un
 *     parfum, une recette de cigarillo, un parcours, une expérience olfactive, un descripteur, deux
 *     terroirs dont un sans coordonnées, un marqueur de civilisation, un fil narratif, des pays GBIF,
 *     une recette et une tradition qui nomment la plante dans leur texte (couches calculées) ;
 *   - des articles qui traitent de P1 : H (F4, sans année), B (F2) et P (F1) ;
 *   - trois énoncés avec ponts « Acceptée » (échelle Moléculaire), « Candidate » (sans échelle),
 *     « Rejetée » (échelle Espace).
 *
 * Chaque cas est joué en visiteur puis en administrateur.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { createAdminContext, createPublicContext } from "./test-support/appel-procedures";
import type { SpecPortrait } from "../shared/dessin/spec";
import { avecEnonces, enoncesPublicsDeLaFiche } from "../shared/echelles";
import { dessinerPortrait } from "../shared/dessin/portrait";
import { etatInitial, lire } from "../shared/dessin/etat";

const ID = 9_814_000;
const J = "lotr4";
const P = (n: number) => ID + n; // plantes 1 à 6
const M = (n: number) => ID + 100 + n; // molécules 1 à 4
const F = (n: number) => ID + 200 + n; // fiches 1 à 4
const LOT = ID + 300;
const BEL = (n: number) => ID + 310 + n;
const RM = ID + 400; // matière première
const RC = (n: number) => ID + 410 + n; // recettes
const CG = ID + 420; // recette de cigarillo
const PC = ID + 430; // parcours
const T = (n: number) => ID + 440 + n; // terroirs
const SL = ID + 450; // fil narratif
const TR = ID + 460; // tradition
const E = (n: number) => ID + 800 + n; // énoncés
const D1 = ID + 850;
const R = (n: number) => ID + 900 + n;
const PLANTES = [P(0), P(99)];
const MOLECULES = [M(0), M(99)];
const FICHES = [F(0), F(99)];
const DEUX_MO = 2 * 1024 * 1024;

const appel = (admin: boolean) => appRouter.createCaller(admin ? createAdminContext() : createPublicContext()) as any;
const portrait = (admin: boolean, id: number, page?: { groupe: string; offset: number }): Promise<SpecPortrait> =>
  appel(admin).figures.portrait({ type: "plante", id, ...(page ?? {}) });

async function nettoyer() {
  await withMysqlConnection(async conn => {
    const q = (sql: string, p: unknown[]) => conn.query(sql, p);
    await q("DELETE FROM rapprochements_proposes WHERE id BETWEEN ? AND ?", [R(0), R(99)]);
    await q("DELETE FROM enonce_entree_liens WHERE enonce_id BETWEEN ? AND ?", [E(0), E(49)]);
    await q("DELETE FROM enonce_document_liens WHERE enonce_id BETWEEN ? AND ?", [E(0), E(49)]);
    await q("DELETE FROM document_entree_liens WHERE document_id = ?", [D1]);
    await q("DELETE FROM enonces WHERE id BETWEEN ? AND ?", [E(0), E(49)]);
    await q("DELETE FROM documents_travail WHERE id = ?", [D1]);
    await q("DELETE FROM entrees_notion WHERE bibliography_entry_id BETWEEN ? AND ?", FICHES);
    await q("DELETE FROM litterature_liens WHERE lot_id = ?", [LOT]);
    await q("DELETE FROM litterature_lots WHERE id = ?", [LOT]);
    await q("DELETE FROM bibliography_entity_links WHERE id BETWEEN ? AND ?", [BEL(0), BEL(9)]);
    await q("DELETE FROM story_elements WHERE storyline_id = ?", [SL]);
    await q("DELETE FROM storylines WHERE id = ?", [SL]);
    await q("DELETE FROM civilizational_markers WHERE plant_id BETWEEN ? AND ?", PLANTES);
    await q("DELETE FROM plant_terroirs WHERE plant_id BETWEEN ? AND ?", PLANTES);
    await q("DELETE FROM terroirs WHERE id BETWEEN ? AND ?", [T(0), T(9)]);
    await q("DELETE FROM descriptor_plant_links WHERE plant_id BETWEEN ? AND ?", PLANTES);
    await q("DELETE FROM olfactive_experiences WHERE plant_id BETWEEN ? AND ?", PLANTES);
    await q("DELETE FROM journey_items WHERE journey_id = ?", [PC]);
    await q("DELETE FROM curated_journeys WHERE id = ?", [PC]);
    await q("DELETE FROM cigarillo_recipe_ingredients WHERE recipe_id = ?", [CG]);
    await q("DELETE FROM cigarillo_recipes WHERE id = ?", [CG]);
    await q("DELETE FROM plant_perfumes WHERE plant_id BETWEEN ? AND ?", PLANTES);
    await q("DELETE FROM recette_raw_materials WHERE raw_material_id = ?", [RM]);
    await q("DELETE FROM recettes WHERE id BETWEEN ? AND ?", [RC(0), RC(9)]);
    await q("DELETE FROM traditions_olfactives WHERE id = ?", [TR]);
    await q("DELETE FROM chemotypes WHERE plant_id BETWEEN ? AND ?", PLANTES);
    await q("DELETE FROM raw_materials WHERE id = ?", [RM]);
    await q("DELETE FROM gene_terpene_links WHERE plant_id BETWEEN ? AND ?", PLANTES);
    await q("DELETE FROM pyrfume_olfactory_descriptors WHERE molecule_id BETWEEN ? AND ?", MOLECULES);
    await q("DELETE FROM plante_rattachements WHERE plant_id BETWEEN ? AND ?", PLANTES);
    await q("DELETE FROM plant_molecules WHERE plant_id BETWEEN ? AND ?", PLANTES);
    await q("DELETE FROM plantes_masquees WHERE plant_id BETWEEN ? AND ?", PLANTES);
    await q("DELETE FROM bibliography_entries WHERE id BETWEEN ? AND ?", FICHES);
    await q("DELETE FROM molecules WHERE id BETWEEN ? AND ?", MOLECULES);
    await q("DELETE FROM plants WHERE id BETWEEN ? AND ?", PLANTES);
  });
}

const COUPLE = `INSERT INTO litterature_liens (entite_type, entite_id, entite_id2, bibliography_entry_id, methode, source, relation, statut, plant_id, molecule_id, lot_id)
  VALUES ('couple', ?, ?, ?, 'A', 'LOTUS', 'rapporte la présence', ?, ?, ?, ?)`;

beforeAll(async () => {
  await nettoyer();
  await withMysqlConnection(async conn => {
    const q = (sql: string, p: unknown[] = []) => conn.query(sql, p);
    const plante = (n: number, nom: string, latin: string | null, nature: string | null, extra: { signature?: string; gbif?: string } = {}) =>
      q("INSERT INTO plants (id, name, latin_name, category, nature, olfactive_signature, gbif_countries) VALUES (?, ?, ?, 'autre', ?, ?, ?)", [
        P(n),
        nom,
        latin,
        nature,
        extra.signature ?? null,
        extra.gbif ?? null,
      ]);
    await plante(1, `Herbe ${J}`, `Herba ${J} prima`, "espèce", { signature: `Une odeur en prose ${J}.`, gbif: JSON.stringify([{ country: "Pays A", count: 3 }, "Pays B"]) });
    await plante(2, `Résine ${J}`, null, "matière");
    await plante(3, `Huile ${J}`, null, "matière");
    await plante(4, `Herbe naine ${J}`, null, "variété");
    await plante(5, `Herbe cachée ${J}`, null, "variété");
    await plante(6, `Plante vide ${J}`, null, null);
    await q("INSERT INTO plantes_masquees (plant_id, raison, origine) VALUES (?, ?, 'test')", [P(5), J]);
    for (const [n, sorte, espece] of [
      [2, "matiere_de", 1],
      [3, "matiere_de", 1],
      [4, "variete_de", 1],
      [5, "variete_de", 1],
    ] as const)
      await q("INSERT INTO plante_rattachements (plant_id, espece_id, type, origine) VALUES (?, ?, ?, 'test-r4')", [P(n), P(espece), sorte]);

    for (const n of [1, 2, 3, 4]) await q("INSERT INTO molecules (id, name) VALUES (?, ?)", [M(n), `Molécule ${n} ${J}`]);
    await q(
      `INSERT INTO plant_molecules (plant_id, molecule_id, source, provenance, percentage_typical, role) VALUES
         (?, ?, 'LOTUS (Wikidata)', 'B', 2.5, 'majeur'), (?, ?, 'LOTUS', 'L', NULL, NULL), (?, ?, 'essai', 'P', NULL, NULL), (?, ?, NULL, 'B', NULL, NULL)`,
      [P(1), M(1), P(1), M(2), P(1), M(3), P(1), M(4)]
    );
    await q("INSERT INTO gene_terpene_links (gene_id, gene_name, terpene_product, terpene_class, plant_id, molecule_id) VALUES (?, ?, ?, 'monoterpène', ?, ?)", [
      `${J}-g1`,
      `GENE${J}`,
      `Molécule 1 ${J}`,
      P(1),
      M(1),
    ]);
    await q("INSERT INTO pyrfume_olfactory_descriptors (molecule_id, dataset, descriptor) VALUES (?, 'essai', 'boisé')", [M(1)]);

    // Les fiches : F1 2005, F2 2015, F3 masquée (créée par l'import, pas publiée), F4 sans année.
    for (const [n, annee] of [
      [1, 2005],
      [2, 2015],
      [3, 2010],
      [4, null],
    ] as const)
      await q("INSERT INTO bibliography_entries (id, entry_key, title, year, journal) VALUES (?, ?, ?, ?, ?)", [F(n), `${J}-${n}`, `Article ${n} ${J}`, annee, `Revue ${J}`]);
    await q("INSERT INTO entrees_notion (bibliography_entry_id, methode, creee_par_import, publique) VALUES (?, 'Notion (Ted)', 1, 0)", [F(3)]);
    await q("INSERT INTO litterature_lots (id, nature, etat) VALUES (?, 'test-r4', 'fini')", [LOT]);
    const rapporte = (fiche: number, molecule: number, statut = "automatique") => q(COUPLE, [P(1), molecule, fiche, statut, P(1), molecule, LOT]);
    await rapporte(F(1), M(1), "validé");
    await rapporte(F(2), M(1));
    await rapporte(F(2), M(2));
    await rapporte(F(3), M(4));
    await rapporte(F(3), M(1));
    await q(
      `INSERT INTO bibliography_entity_links (id, bibliography_id, entity_type, entity_id, provenance, link_type) VALUES
         (?, ?, 'plant', ?, 'H', 'supporting'), (?, ?, 'plant', ?, 'B', 'chemical'), (?, ?, 'plant', ?, 'P', 'supporting')`,
      [BEL(1), F(4), P(1), BEL(2), F(2), P(1), BEL(3), F(1), P(1)]
    );

    // Matière, objet.
    await q("INSERT INTO raw_materials (id, material_id, name, category, plant_id, plant_part) VALUES (?, ?, ?, 'huile_essentielle', ?, 'feuille')", [RM, `${J}-rm`, `Essence ${J}`, P(1)]);
    await q("INSERT INTO chemotypes (name, plant_id, plant_name, dominant_molecule_name) VALUES (?, ?, ?, ?)", [`Chimiotype ${J}`, P(1), `Herbe ${J}`, `Molécule 1 ${J}`]);
    await q("INSERT INTO recettes (id, name, category, description) VALUES (?, ?, 'encens', 'Une recette sans nom de plante.'), (?, ?, 'encens', ?)", [
      RC(1),
      `Recette par la matière ${J}`,
      RC(2),
      `Recette du texte ${J}`,
      `On y brûle de la herba ${J.toUpperCase()} PRIMA séchée.`,
    ]);
    await q("INSERT INTO recette_raw_materials (recette_id, raw_material_id, provenance) VALUES (?, ?, 'B')", [RC(1), RM]);
    await q("INSERT INTO plant_perfumes (plant_id, perfume_name, perfume_house, year) VALUES (?, ?, ?, 1999)", [P(1), `Parfum ${J}`, `Maison ${J}`]);
    await q("INSERT INTO cigarillo_recipes (id, name, slug) VALUES (?, ?, ?)", [CG, `Cigarillo ${J}`, `cigarillo-${J}`]);
    await q("INSERT INTO cigarillo_recipe_ingredients (recipe_id, ingredient_type, ingredient_name, plant_id) VALUES (?, 'other', ?, ?)", [CG, `Herbe ${J}`, P(1)]);
    await q("INSERT INTO curated_journeys (id, code, name, theme) VALUES (?, ?, ?, 'botanical')", [PC, `parcours-${J}`, `Parcours ${J}`]);
    await q("INSERT INTO journey_items (journey_id, item_type, plant_id) VALUES (?, 'plant', ?)", [PC, P(1)]);

    // Corps.
    await q("INSERT INTO olfactive_experiences (plant_id, perception_label, experiencer_name, source_reference) VALUES (?, ?, ?, ?)", [P(1), `Perception ${J}`, `Témoin ${J}`, `Référence ${J}`]);
    await q("INSERT INTO descriptor_plant_links (descriptor_id, descriptor_name, plant_id, source) VALUES (?, ?, ?, 'Pred-O3')", [`${J}-d`, `Descripteur ${J}`, P(1)]);

    // Espace.
    await q("INSERT INTO terroirs (id, terroir_id, name, country, latitude, longitude) VALUES (?, ?, ?, 'Pays A', 43.5, 5.25), (?, ?, ?, 'Pays B', NULL, NULL)", [
      T(1),
      `${J}-t1`,
      `Terroir situé ${J}`,
      T(2),
      `${J}-t2`,
      `Terroir sans coordonnées ${J}`,
    ]);
    await q("INSERT INTO plant_terroirs (plant_id, terroir_id) VALUES (?, ?), (?, ?)", [P(1), T(1), P(1), T(2)]);
    await q("INSERT INTO civilizational_markers (plant_id, civilization, period, start_year, end_year, usage_type) VALUES (?, ?, 'Antiquité', -500, 200, 'ritual')", [P(1), `Civilisation ${J}`]);
    await q("INSERT INTO storylines (id, title, slug, status) VALUES (?, ?, ?, 'active')", [SL, `Récit ${J}`, `recit-${J}`]);
    await q("INSERT INTO story_elements (storyline_id, entity_type, entity_id, role_in_story) VALUES (?, 'plant', ?, 'contexte')", [SL, P(1)]);
    await q("INSERT INTO traditions_olfactives (id, name, symbolicMaterials) VALUES (?, ?, ?)", [TR, `Tradition ${J}`, `herbe ${J}, ambre, cire`]);

    // Les notes de Ted, synthétiques.
    await q("INSERT INTO documents_travail (id, notion_id, titre, type, statut) VALUES (?, ?, ?, 'analyse', 'integre')", [D1, `${J}-d1`, `Document ${J}`]);
    const enonce = (n: number, statut: string, echelle: string | null) =>
      q("INSERT INTO enonces (id, cle, assertion, sujet, predicat, objet, statut, methode, echelle, import_id) VALUES (?, ?, ?, ?, 'contient', 'x', ?, 'test', ?, 7)", [
        E(n),
        `${J}-e${n}`,
        `Affirmation ${n} ${J}`,
        `Herbe ${J}`,
        statut,
        echelle,
      ]);
    await enonce(1, "Canonique", "Moléculaire");
    await enonce(2, "Candidate", null);
    await enonce(3, "Canonique", "Espace");
    await enonce(4, "Canonique", "Matière"); // relié par un pont, sans aucun article
    await enonce(5, "Canonique", "Corps"); // accepté, masqué
    await q("UPDATE enonces SET publique = (id <> ?) WHERE id BETWEEN ? AND ?", [E(5), E(1), E(5)]);
    await q("INSERT INTO enonce_entree_liens (enonce_id, bibliography_entry_id) VALUES (?, ?), (?, ?)", [E(1), F(1), E(3), F(2)]);
    await q("INSERT INTO document_entree_liens (document_id, bibliography_entry_id) VALUES (?, ?)", [D1, F(1)]);
    await q("INSERT INTO enonce_document_liens (enonce_id, document_id) VALUES (?, ?)", [E(2), D1]);
    const pont = (n: number, statut: string) =>
      q(
        `INSERT INTO rapprochements_proposes (id, objet_table, objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, statut)
         VALUES (?, 'enonces', ?, 'sujet', 'Taxon', ?, ?, ?, 'nom contenu', ?)`,
        [R(n), E(n), P(1), `${J}-c${n}`, `Herbe ${J}`, statut]
      );
    await pont(1, "Acceptée");
    await pont(2, "Candidate");
    await pont(3, "Rejetée");
    await pont(4, "Acceptée");
    await pont(5, "Acceptée");
  });
}, 60_000);

afterAll(nettoyer);

const couronne = (s: SpecPortrait, e: string) => s.couronnes.find(c => c.echelle === e)!;
const groupe = (s: SpecPortrait, cle: string) => s.couronnes.flatMap(c => c.groupes).find(g => g.cle === cle)!;
const ids = (s: SpecPortrait, cle: string) => groupe(s, cle).marques.map(m => m.id);

describe("figures.portrait : la fiche ouverte", () => {
  it("NOT_FOUND pour une fiche qui n'existe pas, et pour une plante masquée vue par un visiteur", async () => {
    await expect(portrait(false, P(98))).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(portrait(true, P(98))).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(portrait(false, P(5))).rejects.toMatchObject({ code: "NOT_FOUND" });
    const s = await portrait(true, P(5));
    expect(s.centre).toMatchObject({ id: P(5), masquee: true, nature: "variété" });
  });
  it("le centre : nom, nom latin, nature, adresse ; « masquée » n'est rendu qu'à l'administration", async () => {
    const v = await portrait(false, P(1));
    expect(v.centre).toEqual({ type: "plante", id: P(1), nom: `Herbe ${J}`, nomLatin: `Herba ${J} prima`, nature: "espèce", adresse: `/plantes/${P(1)}` });
    expect((await portrait(true, P(1))).centre.masquee).toBe(false);
    expect((await portrait(false, P(6))).centre.nature).toBe("nature non précisée");
    expect(v).toMatchObject({ figure: "portrait", version: 1 });
    expect(Date.parse(v.instantane)).not.toBeNaN();
    expect(v.regles.disposition).toContain("l'angle ne veut rien dire");
    expect(v.regles.couchesCalculees).toEqual(["recettes_nommant", "traditions_nommant"]);
  });
});

describe("figures.portrait : les cinq couronnes, en visiteur puis en administrateur", () => {
  it("dans l'ordre moléculaire, matière, objet, corps, espace", async () => {
    expect((await portrait(false, P(1))).couronnes.map(c => c.echelle)).toEqual(["moléculaire", "matière", "objet", "corps", "espace"]);
  });
  it("moléculaire : ni P, ni article masqué pour un visiteur ; tout pour l'administration", async () => {
    const v = await portrait(false, P(1));
    expect(ids(v, "contient:sortant:molécule").sort()).toEqual([M(1), M(2), M(4)]);
    const m1 = groupe(v, "contient:sortant:molécule").marques.find(m => m.id === M(1))!;
    expect(m1).toMatchObject({ sigle: "V", etabli: true, preuves: 2, temoins: [F(1), F(2)], adresse: `/molecules/${M(1)}`, dansLaVue: true });
    expect(m1.details).toEqual(expect.arrayContaining([{ cle: "part", libelle: "part", valeur: "2,5 %" }, { cle: "source", libelle: "source", valeur: "LOTUS (Wikidata)" }]));
    expect(groupe(v, "contient:sortant:molécule").marques.find(m => m.id === M(4))!.sigle).toBe("B");
    expect(couronne(v, "moléculaire")).toMatchObject({ total: 4, parSigle: { V: 1, L: 1, B: 2 }, lacune: null });
    expect(ids(v, "genes_terpenes")).toHaveLength(1);

    const a = await portrait(true, P(1));
    expect(ids(a, "contient:sortant:molécule").sort()).toEqual([M(1), M(2), M(3), M(4)]);
    expect(groupe(a, "contient:sortant:molécule").marques.find(m => m.id === M(4))!).toMatchObject({ sigle: "L", temoins: [F(3)] });
    expect(couronne(a, "moléculaire")).toMatchObject({ total: 5, parSigle: { V: 1, L: 2, P: 1, B: 1 } });
  });
  it("matière : ses matières et ses variétés, sans la variété masquée pour un visiteur ; une matière voit son espèce", async () => {
    const v = await portrait(false, P(1));
    expect(ids(v, "issue_de:entrant:matière")).toEqual([RM]);
    expect(ids(v, "matiere_de:entrant:plante").sort()).toEqual([P(2), P(3)]);
    expect(ids(v, "variete_de:entrant:plante")).toEqual([P(4)]);
    expect(ids(v, "chimiotypes")).toHaveLength(1);
    expect(couronne(v, "matière").total).toBe(5);
    const a = await portrait(true, P(1));
    expect(ids(a, "variete_de:entrant:plante").sort()).toEqual([P(4), P(5)]);
    expect(couronne(a, "matière").total).toBe(6);

    const matiere = await portrait(false, P(2));
    expect(groupe(matiere, "matiere_de:sortant:plante").marques).toEqual([expect.objectContaining({ type: "plante", id: P(1), adresse: `/plantes/${P(1)}`, sigle: "B" })]);
    expect(couronne(matiere, "moléculaire").lacune?.phrase).toBe("aucune molécule, aucun gène relevé.");
  });
  it("objet : la recette par la matière, le parfum, la recette de cigarillo, le parcours ; la couche D éteinte et hors des totaux", async () => {
    const v = await portrait(false, P(1));
    expect(groupe(v, "recettes_par_matiere").marques).toEqual([
      expect.objectContaining({ id: RC(1), adresse: `/recette/${RC(1)}`, sigle: "B", details: [{ cle: "par", libelle: "par la matière", valeur: `Essence ${J}` }] }),
    ]);
    expect(groupe(v, "parfums").marques[0]).toMatchObject({ nom: `Parfum ${J}`, adresse: "/parfums" });
    expect(groupe(v, "recettes_cigarillos").marques[0].adresse).toBe(`/recettes-cigarillos/cigarillo-${J}`);
    expect(groupe(v, "parcours").marques[0].adresse).toBe(`/parcours-olfactif/parcours-${J}`);
    const d = groupe(v, "recettes_nommant");
    expect(d).toMatchObject({ calculee: true, allumee: false, total: 1 });
    expect(d.marques[0]).toMatchObject({ id: RC(2), sigle: "D", etabli: false });
    expect(couronne(v, "objet").total).toBe(4);
    expect(couronne(v, "objet").parSigle.D).toBeUndefined();
    expect(d.mention).toBe("1 recette nomme cette plante dans leur texte (calculé)");
  });
  it("corps : l'expérience, le descripteur ; l'odeur décrite est une liste, le profil en prose un voile", async () => {
    const v = await portrait(false, P(1));
    expect(couronne(v, "corps").total).toBe(2);
    expect(groupe(v, "odeur_decrite").liste).toMatchObject({ total: 1, phrase: "1 de ses 3 molécules ont une odeur décrite dans un catalogue importé ; ce n'est pas une mesure sur la plante." });
    expect(couronne(v, "corps").voile).toEqual(["profil olfactif en prose, sans auteur ni source"]);
    expect(groupe(v, "experiences").marques[0].details).toEqual(expect.arrayContaining([{ cle: "reference", libelle: "référence non vérifiée", valeur: `Référence ${J}` }]));
  });
  it("espace : deux terroirs dont un sans coordonnées, le marqueur, le fil narratif ; les pays GBIF en liste ; la tradition calculée", async () => {
    const v = await portrait(false, P(1));
    const terroirs = groupe(v, "terroirs").marques;
    expect(terroirs.map(t => t.adresse).sort()).toEqual([`/terroirs/${T(1)}`, `/terroirs/${T(2)}`]);
    expect(terroirs.find(t => t.id === T(2))!.details).toContainEqual({ cle: "coordonnees", libelle: "coordonnées", valeur: "sans coordonnées" });
    expect(terroirs.find(t => t.id === T(1))!.details).toContainEqual({ cle: "coordonnees", libelle: "coordonnées", valeur: "43,5, 5,25" });
    expect(groupe(v, "marqueurs").marques[0].details).toContainEqual({ cle: "annees", libelle: "années", valeur: "-500 – 200" });
    expect(groupe(v, "fils_narratifs").marques[0]).toMatchObject({ adresse: `/fils-narratifs/recit-${J}`, details: [{ cle: "role", libelle: "rôle dans le récit", valeur: "contexte" }] });
    expect(groupe(v, "pays_gbif").liste?.elements.map(e => e.nom)).toEqual(["Pays A (3 occurrences)", "Pays B"]);
    expect(groupe(v, "traditions_nommant")).toMatchObject({ calculee: true, allumee: false });
    expect(groupe(v, "traditions_nommant").marques[0]).toMatchObject({ id: TR, adresse: `/traditions-olfactives/${TR}`, sigle: "D" });
    expect(couronne(v, "espace").total).toBe(4);
  });
  it("une plante sans aucune relation : cinq couronnes vides, chacune avec sa phrase", async () => {
    const v = await portrait(false, P(6));
    for (const c of v.couronnes) {
      expect(c.total).toBe(0);
      expect(c.lacune?.phrase).toMatch(/^aucun/);
    }
    expect(v.temoins).toEqual([]);
    expect(v.lignes).toEqual([]);
  });
});

describe("figures.portrait : les témoins et les lignes", () => {
  it("les témoins : rangés par année, sans date en dernier ; jamais une fiche masquée pour un visiteur", async () => {
    const v = await portrait(false, P(1));
    expect(v.temoins.map(t => t.id)).toEqual([F(1), F(2), F(4)]);
    expect(v.temoins.find(t => t.id === F(2))).toMatchObject({ annee: 2015, adresse: `/articles/${F(2)}`, marques: 2, traite: "B" });
    expect(v.temoins.find(t => t.id === F(4))).toMatchObject({ annee: null, marques: 0, traite: "H" });
    const a = await portrait(true, P(1));
    expect(a.temoins.map(t => t.id)).toEqual([F(1), F(3), F(2), F(4)]);
    expect(a.temoins.find(t => t.id === F(1))!.traite).toBe("P");
  });
  it("la table jumelle : une ligne par ligne dessinée, aucune P ni N pour un visiteur", async () => {
    const v = await portrait(false, P(1));
    expect(v.lignes.every(l => !["P", "N"].includes(l.provenance))).toBe(true);
    expect(v.lignes.filter(l => l.table === "litterature_liens").map(l => l.temoin).sort()).toEqual([F(1), F(2), F(2)]);
    expect(v.lignes).toContainEqual({ table: "bibliography_entity_links", ligne: String(BEL(1)), provenance: "H", marque: "", groupe: "traite_de:entrant:article", temoin: F(4) });
    const a = await portrait(true, P(1));
    expect(a.lignes.some(l => l.provenance === "P")).toBe(true);
  });
  it("une page d'un groupe : offset et nextOffset", async () => {
    const v = await portrait(false, P(1), { groupe: "contient:sortant:molécule", offset: 2 });
    expect(groupe(v, "contient:sortant:molécule")).toMatchObject({ total: 3, offset: 2, nextOffset: null });
    expect(groupe(v, "contient:sortant:molécule").marques).toHaveLength(1);
  });
  it("le poids : moins de 2 Mo", async () => {
    for (const admin of [false, true]) expect(Buffer.byteLength(JSON.stringify(await portrait(admin, P(1))))).toBeLessThan(DEUX_MO);
  });
  it("la spécification se dessine aux trois tailles, et sa lecture compte comme elle", async () => {
    const v = await portrait(false, P(1));
    for (const t of ["vignette", "figure", "planche"] as const) expect(dessinerPortrait(v, t)).toMatch(/^<svg/);
    const l = lire(v, etatInitial(v));
    expect(l.couronnes.map(c => c.avecAppui)).toEqual(v.couronnes.map(c => c.total));
  });
});

describe("l'administration : les énoncés dans les couronnes", () => {
  it("parFiche est réservée ; ses énoncés entrent dans la couronne de leur échelle, en trait N ; sans échelle, au bord ; un pont rejeté, nulle part", async () => {
    await expect(appel(false).sourcesTed.enonces.parFiche({ type: "plante", id: P(1) })).rejects.toMatchObject({ code: expect.stringMatching(/UNAUTHORIZED|FORBIDDEN/) });
    const donnees = await appel(true).sourcesTed.enonces.parFiche({ type: "plante", id: P(1) });
    const s = avecEnonces(await portrait(true, P(1)), donnees);
    const enonces = groupe(s, "enonces:moléculaire");
    expect(enonces.marques).toEqual([expect.objectContaining({ id: E(1), sigle: "N", type: "énoncé", temoins: [F(1)] })]);
    expect(enonces.marques[0].details).toContainEqual({ cle: "pont", libelle: "pont vers la fiche", valeur: "accepté (V)" });
    expect(s.bord?.enonces).toEqual([{ id: E(2), cle: `${J}-e2`, sigle: "P" }]);
    expect(s.couronnes.flatMap(c => c.groupes).flatMap(g => g.marques).some(m => m.id === E(3))).toBe(false);
    // L'énoncé 4 n'a aucun article : il entre par son pont (écart 9 du rapport R4). Le 5, masqué, n'est vu qu'ici.
    expect(donnees.enonces.map((e: any) => [e.id, e.sigle])).toEqual([[E(1), "V"], [E(2), "P"], [E(4), "V"], [E(5), "V"]]);
    expect(groupe(s, "enonces:matière").marques).toEqual([expect.objectContaining({ id: E(4), sigle: "N", temoins: [] })]);
    expect(groupe(s, "enonces:corps").marques.map(m => m.id)).toEqual([E(5)]);
    expect(s.lignes.filter(l => l.provenance === "N")).toHaveLength(3);
    expect(couronne(s, "moléculaire").parSigle.N).toBe(1);
  });
});

describe("un visiteur : les énoncés publics dans les couronnes (lot S1)", () => {
  it("les publics au pont accepté, avec leurs notices ; ni candidat, ni rejeté, ni masqué", async () => {
    const page = await appel(false).enonces.parObjet({ type: "plante", id: P(1), limite: 200 });
    expect(page.lignes.map((l: any) => l.id).sort()).toEqual([E(1), E(4)]);
    const s = avecEnonces(await portrait(false, P(1)), enoncesPublicsDeLaFiche(page.lignes), { publics: true });
    expect(groupe(s, "enonces:moléculaire").marques).toEqual([expect.objectContaining({ id: E(1), sigle: "N", temoins: [F(1)] })]);
    expect(groupe(s, "enonces:matière").marques.map(m => m.id)).toEqual([E(4)]);
    expect(s.bord?.enonces).toEqual([]);
    const texte = JSON.stringify(s);
    for (const interdit of [`${J}-e2`, `${J}-e3`, `${J}-e5`, "candidat (P)", `Document ${J}`]) expect(texte, interdit).not.toContain(interdit);
    expect(s.couronnes.flatMap(c => c.groupes).flatMap(g => g.marques).filter(m => m.type === "énoncé").map(m => m.id).sort()).toEqual([E(1), E(4)]);
  });
});
