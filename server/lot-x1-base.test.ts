/**
 * Lot X1 : relations.sousGraphe, la lecture de l'explorateur, sur la base de test (noms inventés,
 * aucune note de Ted).
 *
 * Le jeu d'essai :
 *   - P1, une espèce : trois molécules B, une P, deux témoins L ou V et un masqué, une matière rattachée
 *     (P2), une variété masquée (P3), un terroir et un marqueur (tables hors de la vue), un article
 *     qui en traite ; M1, une molécule ubiquiste, portée aussi par soixante plantes (dont une masquée) ;
 *   - F1 rapporte trois couples et traite de P1 et de M1 ; F2 rapporte un même couple ; F3 est masquée ;
 *   - E1, public, relié à P1, M1, un axe, un thème, un lieu-période, appuyé sur F1 et sur F3 ; E2, non
 *     public ; E3, public, au pont candidat vers P1, au même sujet écrit qu'E1 ;
 *   - P4, une plante à 900 molécules, que 420 autres plantes partagent.
 * Chaque lecture est jouée en visiteur puis en administrateur. Rien n'est écrit par la procédure.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { createAdminContext, createPublicContext } from "./test-support/appel-procedures";
import { CLES_DES_CATEGORIES } from "../shared/categories";
import { OBJETS } from "../shared/objets";
import { avecEnonces, enoncesPublicsDeLaFiche } from "../shared/echelles";
import { appliquer, empreinteDe, etatInitial, lireRelations } from "../shared/dessin/etat";
import { dessinerGraphe } from "../shared/dessin/graphe";
import { portraitDesRelations } from "../shared/dessin/relations";
import type { SpecRelations, TypeDeCentre } from "../shared/dessin/spec";

const ID = 9_816_000;
const J = "lotx1";
const P = (n: number) => ID + n; // 1 à 4 ; 11 à 70 : les soixante
const PG = (n: number) => ID + 3000 + n; // 420 plantes
const M = (n: number) => ID + 100 + n;
const MG = (n: number) => ID + 1000 + n; // 900 molécules
const F = (n: number) => ID + 200 + n;
const E = (n: number) => ID + 300 + n;
const R = (n: number) => ID + 400 + n;
const AXE = ID + 500;
const AXE_DU_THEME = ID + 501;
const THEME = ID + 510;
const LIEU = ID + 520;
const DOC = ID + 530;
const LOT = ID + 540;
const T1 = ID + 550;
const BEL = (n: number) => ID + 560 + n;
const DEUX_MO = 2 * 1024 * 1024;
const VIEUX = "2020-01-01 00:00:00";

const PLANTES = "contient:entrant:plante";
const MOLECULES = "contient:sortant:molécule";

const appel = (admin: boolean) => appRouter.createCaller(admin ? createAdminContext() : createPublicContext()) as any;
const lire = (admin: boolean, type: TypeDeCentre, id: number, plus: object = {}): Promise<SpecRelations> => appel(admin).relations.sousGraphe({ centre: { type, id }, limite: 400, ...plus });
const TOUS = ["V", "N", "L", "B", "H", "P"];
const g = (s: SpecRelations, cle: string) => s.groupes.find(x => x.cle === cle)!;
const ids = (s: SpecRelations, cle: string) => g(s, cle).marques.map(m => m.id).sort();
const sql = async (requete: string, params: unknown[] = []): Promise<any[]> =>
  withMysqlConnection(async conn => {
    const [rows] = await conn.query(requete, params);
    return rows as any[];
  });

async function nettoyer() {
  const e = [ID, ID + 4999];
  for (const [table, colonne] of [
    ["rapprochements_proposes", "id"],
    ["enonce_entree_liens", "enonce_id"],
    ["enonce_document_liens", "enonce_id"],
    ["enonces", "id"],
    ["documents_travail", "id"],
    ["entrees_notion", "bibliography_entry_id"],
    ["litterature_liens", "lot_id"],
    ["litterature_lots", "id"],
    ["bibliography_entity_links", "id"],
    ["bibliography_axis_links", "bibliography_id"],
    ["theme_axe", "thematic_axis_id"],
    ["thematic_axes", "id"],
    ["research_axes", "id"],
    ["lieux_periodes", "id"],
    ["civilizational_markers", "plant_id"],
    ["plant_terroirs", "plant_id"],
    ["terroirs", "id"],
    ["pyrfume_olfactory_descriptors", "molecule_id"],
    ["plante_rattachements", "plant_id"],
    ["plant_molecules", "plant_id"],
    ["plantes_masquees", "plant_id"],
    ["bibliography_entries", "id"],
    ["molecules", "id"],
    ["plants", "id"],
  ])
    await sql(`DELETE FROM ${table} WHERE ${colonne} BETWEEN ? AND ?`, e);
}

const suite = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

beforeAll(async () => {
  await nettoyer();
  const plantes: unknown[][] = [
    [P(1), `Herbe ${J}`, "autre", "espèce"],
    [P(2), `Résine ${J}`, "autre", "matière"],
    [P(3), `Herbe cachée ${J}`, "autre", "variété"],
    [P(4), `Grande herbe ${J}`, "autre", null],
    ...suite(60).map(i => [P(10 + i), `Voisine ${i} ${J}`, "autre", null]),
    ...suite(420).map(i => [PG(i), `Lointaine ${i} ${J}`, "autre", null]),
  ];
  await sql("INSERT INTO plants (id, name, category, nature) VALUES ?", [plantes]);
  await sql("INSERT INTO plantes_masquees (plant_id, raison, origine) VALUES ?", [[[P(3), "essai", "test"], [P(70), "essai", "test"]]]);
  await sql("INSERT INTO plante_rattachements (plant_id, espece_id, type, origine) VALUES ?", [[[P(2), P(1), "matiere_de", "test"], [P(3), P(1), "variete_de", "test"]]]);
  await sql("INSERT INTO molecules (id, name) VALUES ?", [[...suite(5).map(i => [M(i), `Molécule ${i} ${J}`]), ...suite(900).map(i => [MG(i), `Composé ${i} ${J}`])]]);
  const couples: unknown[][] = [
    [P(1), M(1), "B", VIEUX],
    [P(1), M(2), "B", VIEUX],
    [P(1), M(3), "B", "2026-12-21 10:00:00"],
    [P(1), M(4), "P", VIEUX],
    [P(2), M(1), "B", VIEUX],
    [P(2), M(2), "B", VIEUX],
    [P(2), M(3), "B", VIEUX],
    ...suite(60).map(i => [P(10 + i), M(1), "B", VIEUX]),
    ...suite(900).map(i => [P(4), MG(i), "B", VIEUX]),
    ...suite(420).flatMap(i => [[PG(i), MG(i), "B", VIEUX], [PG(i), MG(900 - i), "B", VIEUX]]),
  ];
  await sql("INSERT INTO plant_molecules (plant_id, molecule_id, provenance, created_at) VALUES ?", [couples]);
  await sql("INSERT INTO pyrfume_olfactory_descriptors (molecule_id, dataset, descriptor) VALUES ?", [[[M(1), "jeu-a", "boisé"], [M(1), "jeu-b", "boisé"], [M(1), "jeu-a", "frais"]]]);
  await sql("INSERT INTO terroirs (id, terroir_id, name, country) VALUES (?, ?, ?, 'Pays A')", [T1, `${J}-t`, `Terroir ${J}`]);
  await sql("INSERT INTO plant_terroirs (plant_id, terroir_id) VALUES (?, ?)", [P(1), T1]);
  await sql("INSERT INTO civilizational_markers (plant_id, civilization, period, start_year, end_year, usage_type) VALUES (?, ?, 'essai', -500, 200, 'ritual')", [P(1), `Civilisation ${J}`]);

  await sql("INSERT INTO bibliography_entries (id, entry_key, title, year) VALUES ?", [suite(3).map(i => [F(i), `${J}-${i}`, `Article ${i} ${J}`, 2000 + i])]);
  await sql("INSERT INTO entrees_notion (bibliography_entry_id, methode, creee_par_import, publique) VALUES (?, 'Notion (Ted)', 1, 0)", [F(3)]);
  await sql("INSERT INTO litterature_lots (id, nature, etat) VALUES (?, 'test-x1', 'fini')", [LOT]);
  const rapporte = (fiche: number, plante: number, molecule: number, statut: string) => ["couple", plante, molecule, fiche, "A", "LOTUS", "rapporte la présence", statut, plante, molecule, LOT, VIEUX];
  await sql("INSERT INTO litterature_liens (entite_type, entite_id, entite_id2, bibliography_entry_id, methode, source, relation, statut, plant_id, molecule_id, lot_id, cree_le) VALUES ?", [
    [rapporte(F(1), P(1), M(1), "validé"), rapporte(F(1), P(1), M(5), "automatique"), rapporte(F(1), P(2), M(1), "automatique"), rapporte(F(2), P(1), M(1), "automatique"), rapporte(F(3), P(1), M(2), "automatique"), rapporte(F(1), P(3), M(1), "automatique")],
  ]);
  await sql("INSERT INTO bibliography_entity_links (id, bibliography_id, entity_type, entity_id, provenance, link_type) VALUES ?", [
    [[BEL(1), F(1), "plant", P(1), "B", "chemical"], [BEL(2), F(1), "molecule", M(1), "H", "chemical"], [BEL(3), F(2), "plant", P(1), "P", "chemical"], [BEL(4), F(3), "plant", P(1), "B", "chemical"]],
  ]);

  for (const [id, code] of [[AXE, "AX81"], [AXE_DU_THEME, "AX82"]] as const)
    await sql("INSERT INTO research_axes (id, axis_code, code, name, short_name, emoji, description, color) VALUES (?, ?, ?, ?, 'axe', '•', 'essai', '#000')", [id, code, code, `Axe ${code} ${J}`]);
  await sql("INSERT INTO thematic_axes (id, axis_code, name, meta_axis) VALUES (?, 'TX1', ?, 'other')", [THEME, `Thème ${J}`]);
  await sql("INSERT INTO theme_axe (thematic_axis_id, research_axis_id) VALUES (?, ?)", [THEME, AXE_DU_THEME]);
  await sql("INSERT INTO bibliography_axis_links (bibliography_id, axis_id) VALUES (?, ?)", [F(1), AXE]);
  await sql("INSERT INTO lieux_periodes (id, cle, nom) VALUES (?, ?, ?)", [LIEU, `${J}-lieu`, `Lieu ${J}`]);
  await sql("INSERT INTO documents_travail (id, notion_id, titre) VALUES (?, ?, ?)", [DOC, `${J}-doc`, `Document ${J}`]);
  for (const [n, echelle, publique] of [[1, "Moléculaire", 1], [2, "Matière", 0], [3, null, 1]] as const)
    await sql("INSERT INTO enonces (id, cle, assertion, sujet, predicat, objet, statut, methode, echelle, publique) VALUES (?, ?, ?, ?, 'contient', 'x', 'Canonique', 'saisie', ?, ?)", [E(n), `corpus-${J}#E${n}`, `Affirmation ${n} ${J}`, n === 2 ? "Autre sujet" : `Sujet commun ${J}`, echelle, publique]);
  const pont = (n: number, e: number, champ: string, type: string, cible: number, statut: string, libelle: string) => [R(n), "enonces", E(e), champ, type, cible, `${J}-${n}`, libelle, "essai", statut, VIEUX, VIEUX];
  await sql("INSERT INTO rapprochements_proposes (id, objet_table, objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, statut, cree_le, decide_le) VALUES ?", [
    [
      pont(1, 1, "sujet", "Taxon", P(1), "Acceptée", `Herbe ${J}`),
      pont(2, 1, "objet", "Molécule", M(1), "Acceptée", `Molécule 1 ${J}`),
      pont(3, 1, "contexte", "Axe", AXE, "Acceptée", `AX81 ${J}`),
      pont(4, 1, "contexte", "Thème", THEME, "Acceptée", `Thème ${J}`),
      pont(5, 1, "contexte", "Lieu-période", LIEU, "Acceptée", `Lieu ${J}`),
      pont(6, 2, "sujet", "Taxon", P(1), "Acceptée", `Herbe ${J}`),
      pont(7, 3, "sujet", "Taxon", P(1), "Candidate", `Herbe ${J}`),
    ],
  ]);
  await sql("INSERT INTO enonce_entree_liens (enonce_id, bibliography_entry_id) VALUES ?", [[[E(1), F(1)], [E(1), F(3)], [E(2), F(1)]]]);
  await sql("INSERT INTO enonce_document_liens (enonce_id, document_id) VALUES (?, ?)", [E(1), DOC]);
}, 60_000);

afterAll(nettoyer);

/** Ce qu'aucune réponse à un visiteur ne porte. */
function sansRienDeReserve(s: SpecRelations) {
  const t = JSON.stringify(s);
  for (const interdit of [`Herbe cachée ${J}`, `Article 3 ${J}`, `Document ${J}`, "Affirmation 2", "Affirmation 3 lotx1x", `corpus-${J}`, `Voisine 60 ${J}`]) expect(t, interdit).not.toContain(interdit);
  for (const l of s.lignes) if (!l.groupe.startsWith("s_appuie_sur")) expect(["P", "N"], JSON.stringify(l)).not.toContain(l.provenance);
}

describe("une plante", () => {
  it("un groupe par catégorie, vides compris ; un visiteur n'a ni P, ni N, ni masqué, ni non public", async () => {
    const s = await lire(false, "plante", P(1), { sigles: TOUS });
    expect(s.groupes.map(x => x.cle)).toEqual(CLES_DES_CATEGORIES.plante);
    expect(ids(s, MOLECULES)).toEqual([M(1), M(2), M(3), M(5)]);
    expect(g(s, MOLECULES).parSigle).toEqual({ V: 1, L: 1, B: 2 });
    expect(g(s, MOLECULES).marques[0]).toMatchObject({ id: M(1), sigle: "V", temoins: [F(1), F(2)], etabli: true });
    expect(ids(s, "matiere_de:entrant:plante")).toEqual([P(2)]);
    expect(g(s, "variete_de:entrant:plante")).toMatchObject({ total: 0, marques: [], absence: "aucun rattachement" });
    expect(ids(s, "terroirs")).toEqual([T1]);
    expect(g(s, "marqueurs").total).toBe(1);
    expect(ids(s, "traite_de:entrant:article")).toEqual([F(1)]);
    expect(ids(s, "porte_sur:entrant:énoncé")).toEqual([E(1)]);
    expect(g(s, "porte_sur:entrant:énoncé").marques[0]).toMatchObject({ sigle: "V", temoins: [F(1)], adresse: `/enonces/${E(1)}` });
    expect(g(s, "recettes_nommant")).toMatchObject({ calculee: true, allumee: false });
    expect(s.temoins.map(t => t.id)).toEqual([F(1), F(2)]);
    expect(s.centre).toMatchObject({ type: "plante", nature: "espèce", adresse: `/plantes/${P(1)}` });
    sansRienDeReserve(s);
  });

  it("l'administration voit tout, avec les sigles P et N cochés, et seulement alors", async () => {
    const s = await lire(true, "plante", P(1), { sigles: TOUS });
    expect(ids(s, MOLECULES)).toEqual([M(1), M(2), M(3), M(4), M(5)]);
    expect(ids(s, "variete_de:entrant:plante")).toEqual([P(3)]);
    expect(ids(s, "traite_de:entrant:article")).toEqual([F(1), F(2), F(3)]);
    expect(ids(s, "porte_sur:entrant:énoncé")).toEqual([E(1), E(2), E(3)]);
    expect(g(s, "porte_sur:entrant:énoncé").marques.find(m => m.id === E(3))).toMatchObject({ sigle: "P", etabli: false });
    const parDefaut = await lire(true, "plante", P(1));
    expect(ids(parDefaut, "porte_sur:entrant:énoncé")).toEqual([E(1), E(2)]);
    expect(ids(parDefaut, MOLECULES)).not.toContain(M(4));
  });

  it("les catégories choisies ont des marques ; les autres gardent leur compte", async () => {
    const s = await lire(false, "plante", P(1), { categories: ["terroirs"] });
    expect(g(s, "terroirs")).toMatchObject({ choisi: true, total: 1 });
    expect(g(s, MOLECULES)).toMatchObject({ choisi: false, total: 4, marques: [], nextOffset: null });
    expect(new Set(s.lignes.map(l => l.groupe))).toEqual(new Set(["terroirs"]));
  });

  it("un sigle décoché retire ses lignes, pas les autres", async () => {
    const s = await lire(false, "plante", P(1), { sigles: ["L", "V"] });
    expect(ids(s, MOLECULES)).toEqual([M(1), M(5)]);
    expect(g(s, "terroirs").total).toBe(0);
  });

  it("« depuis » garde les lignes récentes", async () => {
    const s = await lire(false, "plante", P(1), { depuis: "2026-12-20" });
    expect(ids(s, MOLECULES)).toEqual([M(3)]);
    expect(ids(s, "terroirs")).toEqual([T1]);
    expect(g(s, "porte_sur:entrant:énoncé").total).toBe(0);
    expect(s.regles.sansDate).toEqual([]);
    expect(ids(await lire(true, "plante", P(1), { depuis: "2019-12-20" }), "porte_sur:entrant:énoncé")).toEqual([E(1), E(2)]);
  });

  it("le portrait du lot R4 et l'explorateur ont la même empreinte, avant et après un retrait", async () => {
    for (const admin of [false, true]) {
      const r4 = await appel(admin).figures.portrait({ type: "plante", id: P(1) });
      const donnees = admin
        ? await appel(true).sourcesTed.enonces.parFiche({ type: "plante", id: P(1) })
        : enoncesPublicsDeLaFiche((await appel(false).enonces.parObjet({ type: "plante", id: P(1) })).lignes);
      const portrait = avecEnonces(r4, donnees, { publics: !admin });
      const spec = await lire(admin, "plante", P(1), { sigles: TOUS });
      const relu = portraitDesRelations(spec);
      const depart = [portrait, spec, relu].map(s => empreinteDe(s, etatInitial(s)));
      expect(new Set(depart).size, depart.join("\n")).toBe(1);
      const retrait = { action: "exclure", cible: { genre: "temoin", id: F(2) } } as const;
      const apres = [portrait, spec, relu].map(s => empreinteDe(s, appliquer(s, etatInitial(s), retrait)));
      expect(new Set(apres).size, apres.join("\n")).toBe(1);
      expect(apres[0]).not.toBe(depart[0]);
    }
  });

  it("une plante masquée répond NOT_FOUND à un visiteur ; une plante absente à tous", async () => {
    await expect(lire(false, "plante", P(3))).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await lire(true, "plante", P(3))).centre.masquee).toBe(true);
    await expect(lire(true, "plante", ID + 4999)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("le second saut", () => {
  const deux = (categorie: string, relation: string) => ({ profondeur: 2, developper: { categorie, relation } });

  it("d'une plante, celles qui partagent ses molécules : un compte par plante, sans elle-même ni les masquées", async () => {
    const s = await lire(false, "plante", P(1), deux(MOLECULES, PLANTES));
    // P2 par trois molécules (la mieux établie est lue : V puis L, donc L), cinquante-neuf voisines par M1 (la soixantième est masquée).
    expect(s.second).toMatchObject({ total: 60, developpees: { nombre: 4, total: 4 } });
    expect(s.second!.objets[0]).toMatchObject({ type: "plante", id: P(2), n: 3, sigle: "L" });
    expect(s.second!.objets[0].via).toHaveLength(3);
    expect(s.second!.objets.some(o => [P(1), P(70)].includes(o.id as number))).toBe(false);
    sansRienDeReserve(s);
    expect((await lire(true, "plante", P(1), deux(MOLECULES, PLANTES))).second!.total).toBe(62);
  });

  it("d'une molécule ubiquiste, d'un article, d'un énoncé", async () => {
    const m = await lire(false, "molécule", M(1), deux(PLANTES, MOLECULES));
    expect(m.second!.developpees).toEqual({ nombre: 40, total: 61 });
    expect(m.second!.objets.map(o => [o.id, o.n])).toEqual([[M(2), 2], [M(3), 2], [M(5), 1]]);
    const a = await lire(false, "article", F(1), deux("rapporte:sortant:plante", MOLECULES));
    expect(a.second!.objets.find(o => o.id === M(1))).toMatchObject({ n: 2 });
    const e = await lire(false, "énoncé", E(1), deux("porte_sur:sortant:plante", MOLECULES));
    expect(e.second!.total).toBe(4);
  });

  it("une relation qui ne part pas de la catégorie n'est pas suivie ; à un saut, rien", async () => {
    expect((await lire(false, "plante", P(1), deux(MOLECULES, MOLECULES))).second).toBeUndefined();
    expect((await lire(false, "plante", P(1), { ...deux(MOLECULES, PLANTES), profondeur: 1 })).second).toBeUndefined();
  });

  it("900 marques et 420 plantes atteintes : les plafonds, et moins de 2 Mo", async () => {
    const s = await lire(true, "plante", P(4), { ...deux(MOLECULES, PLANTES), sigles: TOUS });
    expect(g(s, MOLECULES)).toMatchObject({ total: 900, nextOffset: 400 });
    expect(g(s, MOLECULES).marques).toHaveLength(400);
    expect(s.second).toMatchObject({ total: 420, developpees: { nombre: 40, total: 900 } });
    expect(s.second!.objets).toHaveLength(400);
    expect(s.second!.objets[0].n).toBe(2);
    expect(Buffer.byteLength(JSON.stringify(s))).toBeLessThan(DEUX_MO);
    expect(Buffer.byteLength(dessinerGraphe(s, "planche", etatInitial(s)))).toBeLessThan(DEUX_MO);
    const suite2 = await lire(false, "plante", P(4), { categories: [MOLECULES], offset: 800 });
    expect(g(suite2, MOLECULES)).toMatchObject({ offset: 800, nextOffset: null });
    expect(g(suite2, MOLECULES).marques).toHaveLength(100);
  });
});

describe("une molécule, un article, un énoncé", () => {
  it("une molécule : ses plantes, ses articles, ses énoncés, l'odeur décrite", async () => {
    const s = await lire(false, "molécule", M(1), { sigles: TOUS });
    // Les plantes sont comptées par nature : une matière et son espèce ne s'additionnent pas.
    expect(["espèce", "matière", "variété", "non précisée"].map(n => g(s, `${PLANTES}:${n}`).total)).toEqual([1, 1, 0, 59]);
    expect(g(s, `${PLANTES}:espèce`).marques[0]).toMatchObject({ id: P(1), sigle: "V", temoins: [F(1), F(2)] });
    expect(ids(s, "traite_de:entrant:article")).toEqual([F(1)]);
    expect(ids(s, "porte_sur:entrant:énoncé")).toEqual([E(1)]);
    expect(g(s, "odeur_decrite").liste).toMatchObject({ total: 2 });
    expect(s.groupes.some(x => x.cle === "mentionne:entrant:rareté")).toBe(false);
    sansRienDeReserve(s);
    expect((await lire(true, "molécule", M(1), { sigles: TOUS })).groupes.map(x => x.cle)).toEqual(CLES_DES_CATEGORIES["molécule"].filter(c => c !== "notices_du_couple"));
  });

  it("un article : ce qu'il rapporte, ce dont il traite, ses axes, les autres articles (D, éteints)", async () => {
    const s = await lire(false, "article", F(1), { sigles: TOUS });
    expect(g(s, "rapporte:sortant:plante").marques.map(m => [m.id, m.sigle, m.details[0].valeur])).toEqual([[P(1), "V", "2"], [P(2), "L", "1"]]);
    expect(ids(s, "rapporte:sortant:molécule")).toEqual([M(1), M(5)]);
    // La vue ne relie pas l'article à la plante : la marque ouvre « D'où vient-elle ? », pas « Pourquoi ce lien ? ».
    expect(g(s, "rapporte:sortant:plante").marques.every(m => !m.dansLaVue)).toBe(true);
    expect(ids(s, "traite_de:sortant:plante")).toEqual([P(1)]);
    expect(g(s, "traite_de:sortant:molécule").marques[0]).toMatchObject({ id: M(1), sigle: "H" });
    expect(ids(s, "s_appuie_sur:entrant:énoncé")).toEqual([E(1)]);
    expect(g(s, "axes_de_l_article").marques[0]).toMatchObject({ type: "axe", id: AXE, sigle: "B", voie: "direct", adresse: "/axes-recherche/AX81" });
    expect(g(s, "autres_articles")).toMatchObject({ calculee: true, allumee: false, total: 1 });
    expect(g(s, "autres_articles").marques[0]).toMatchObject({ id: F(2), sigle: "D", etabli: false });
    sansRienDeReserve(s);
    expect(ids(await lire(true, "article", F(1), { sigles: TOUS }), "s_appuie_sur:entrant:énoncé")).toEqual([E(1), E(2)]);
    await expect(lire(false, "article", F(3))).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await lire(true, "article", F(3))).centre.masquee).toBe(true);
  });

  it("un énoncé : ses ponts, sa notice publique, l'axe de son thème ; le lieu-période par son nom seul", async () => {
    const s = await lire(false, "énoncé", E(1), { sigles: TOUS });
    expect(ids(s, "porte_sur:sortant:plante")).toEqual([P(1)]);
    expect(ids(s, "porte_sur:sortant:molécule")).toEqual([M(1)]);
    const axes = g(s, "porte_sur:sortant:axe").marques;
    expect(axes.find(m => m.id === AXE)).toMatchObject({ voie: "direct", adresse: "/axes-recherche/AX81" });
    expect(axes.find(m => m.id === AXE_DU_THEME)).toMatchObject({ voie: "thème", sigle: "V", chemins: [`par le thème TX1 « Thème ${J} »`] });
    expect(g(s, "porte_sur:sortant:thème").marques[0]).toMatchObject({ id: THEME, adresse: null });
    expect(g(s, "porte_sur:sortant:lieu-période").marques[0]).toMatchObject({ id: LIEU, nom: `Lieu ${J}`, adresse: null, dansLaVue: false });
    expect(ids(s, "s_appuie_sur:sortant:article")).toEqual([F(1)]);
    expect(ids(s, "meme_sujet_ecrit")).toEqual([E(3)]);
    expect(s.centre).toMatchObject({ type: "énoncé", nom: "E1", nature: "Canonique" });
    sansRienDeReserve(s);
    const a = await lire(true, "énoncé", E(1), { sigles: TOUS });
    expect(ids(a, "s_appuie_sur:sortant:article")).toEqual([F(1), F(3)]);
    expect(ids(a, "s_appuie_sur:sortant:document")).toEqual([DOC]);
    await expect(lire(false, "énoncé", E(2))).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await lire(true, "énoncé", E(2))).centre.nature).toBe("Canonique");
  });
});

it("tout type rendu est déclaré dans shared/objets.ts, et la liste compte comme le graphe", async () => {
  for (const [type, id] of [["plante", P(1)], ["molécule", M(1)], ["article", F(1)], ["énoncé", E(1)]] as const) {
    const s = await lire(true, type, id, { sigles: TOUS });
    for (const x of s.groupes) for (const m of x.marques) expect(OBJETS[m.type], m.type).toBeDefined();
    const lecture = lireRelations(s, etatInitial(s));
    const dessinees = new Set([...dessinerGraphe(s, "figure", etatInitial(s)).matchAll(/data-marque="([^"]+)"/g)].map(x => x[1]));
    const attendues = lecture.groupes.filter(x => x.dessine && x.groupe.genre === "marques").flatMap(x => x.marques.map(m => m.marque.cle));
    expect(dessinees.size, type).toBe(attendues.length);
  }
});

it("les requêtes du second saut suivent les index de plant_molecules et de litterature_liens", async () => {
  const [{ n }] = await sql("SELECT COUNT(*) AS n FROM plant_molecules");
  expect(Number(n)).toBeGreaterThan(1000);
  const plan = await sql(
    `EXPLAIN SELECT DISTINCT b_id, a_id, provenance, preuve_type, preuve_id FROM relations
      WHERE b_type = ? COLLATE utf8mb4_bin AND b_id IN (?) AND relation = ? COLLATE utf8mb4_bin AND a_type = ? COLLATE utf8mb4_bin AND provenance IN ('V' COLLATE utf8mb4_bin, 'L' COLLATE utf8mb4_bin, 'B' COLLATE utf8mb4_bin, 'H' COLLATE utf8mb4_bin)`,
    ["molécule", suite(40).map(MG), "contient", "plante"]
  );
  if (process.env.EXPLAIN_X1) console.table(plan.map(l => ({ type: l.select_type, table: l.table, acces: l.type, cle: l.key, lignes: l.rows, extra: l.Extra })));
  // MySQL nomme l'index dans `key`, TiDB dans `access object`.
  const cles = plan.map(l => l.key ?? /index:(\w+)/.exec(String(l["access object"] ?? ""))?.[1]).filter(Boolean);
  expect(cles.length, JSON.stringify(plan)).toBeGreaterThanOrEqual(2);
});
