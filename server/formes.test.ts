/** Lot X1, parcours 2 : les formes, le jeu local, la question et le dossier, sans base ni navigateur. */
import { execFileSync } from "node:child_process";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CATEGORIES } from "../shared/categories";
import { etatInitial, lireRelations } from "../shared/dessin/etat";
import { assemblerRelations } from "../shared/dessin/relations";
import type { MarqueBrute } from "../shared/dessin/assembler";
import { NOTICE_SEULE, SANS_CATEGORIE, SANS_SOURCE, rangerLeDossier } from "../shared/dossier";
import { empiler, enMarkdown, enqueteVide, type Etape } from "../shared/enquete";
import { adresseDeLaRecherche, adresseDeLaSelection, demandeDeLaSelection, ecrireSelection, exporterExploration, lireRecherche, lireSelection, selectionDArrivee, selectionParDefaut } from "../shared/exploration";
import { COLONNES_DES_FORMES, LANGUE_NON_RENSEIGNEE, contient, direLesEcritures, ecrituresDe, estCherchable, formeDe } from "../shared/formes";
import { CLES_DES_CATEGORIES } from "../shared/categories";
import { formesPriveesDe, formesPriveesQuiPortent, lireJeuLocal, oublierLeJeuLocal } from "./_core/jeuLocal";
import { pageAvecBandeau } from "./_core/lectureSeule";
import { conditionDeRecherche, listeDeNoms } from "./db/formes";
import { ARABE, HAN, HAN_PRIVE, P2, ecrireLeJeuLocal, formesPrivees } from "./test-support/x1-noms";

describe("l'écriture se détecte, la langue ne se devine pas", () => {
  it.each([
    ["Lígnum", ["latine"]],
    [HAN, ["han"]],
    [ARABE, ["arabe"]],
    ["कल्पित", ["devanagari"]],
    ["ξύλον", ["grecque"]],
    ["дерево", ["cyrillique"]],
    ["ծառ", ["arménienne"]],
    ["나무", ["hangul"]],
    ["ウッド", ["kana"]],
    ["こーひー", ["kana"]],
    ["עץ", ["hébraïque"]],
    ["ไม้", ["thaïe"]],
    ["ხე", ["autre"]],
    ["香り", ["han", "kana"]],
    ["80-56-8", ["autre"]],
    ["", ["autre"]],
    ["α-fictol", ["latine", "grecque"]],
    [`${HAN} ab`, ["han", "latine"]],
    ["ab 木香", ["latine", "han"]],
  ])("%s : %j", (graphie, attendu) => expect(ecrituresDe(graphie)).toEqual(attendu));

  it("une chaîne mêlée dit toutes ses écritures", () => expect(direLesEcritures(ecrituresDe("α-fictol 木"))).toBe("latine, avec grecque et han"));

  it("sans colonne qui la dise, la langue est « non renseignée », même pour une écriture reconnue", () => {
    const o = { type: "plante", id: 1, nom: "x", adresse: null };
    for (const [c, { langue }] of Object.entries(COLONNES_DES_FORMES)) expect(langue, c).toBe(/latin_name|synonyms/.test(c) && c.startsWith("plants") ? "latin scientifique" : c === "molecules.name_en" ? "anglais" : LANGUE_NON_RENSEIGNEE);
    expect(formeDe(HAN, "plants.name", o)).toMatchObject({ graphie: HAN, ecritures: ["han"], langue: LANGUE_NON_RENSEIGNEE, statut: "relevée" });
    expect(formeDe(ARABE, "enonces.objet", o, null)).toMatchObject({ graphie: ARABE, langue: LANGUE_NON_RENSEIGNEE, cible: null });
  });
});

describe("comparer une graphie", () => {
  it("la casse et les accents ne s'ignorent qu'en écriture latine", () => {
    expect(contient("Lígnum Ḟictum", "LIGNUM fic")).toBe(true);
    expect(contient("Lignum", "lígnum")).toBe(true);
    expect(contient("e\u0301corce", "Écorce")).toBe(true);
    expect(contient("ΞΎΛΟΝ", "ξύλον")).toBe(false);
    expect(contient("ξυλον", "ξύλον")).toBe(false);
    expect(contient("عُود", "عود")).toBe(false);
    expect(contient("虚構", "虛構")).toBe(false);
    expect(contient("α-fictol", "alpha")).toBe(false);
  });
  it("la condition SQL suit la même règle, jokers neutralisés, guillemets d'une liste JSON échappés", () => {
    expect(conditionDeRecherche([{ sql: "p.name" }], "50%_a")).toEqual({ sql: "(p.name COLLATE utf8mb4_unicode_ci LIKE ?)", params: ["%50\\%\\_a%"] });
    expect(conditionDeRecherche([{ sql: "p.name" }], HAN).sql).toContain("utf8mb4_bin");
    expect(conditionDeRecherche([{ sql: "x", json: true }], '"L."').params).toEqual(['%\\\\"L.\\\\"%']);
  });
  it("ni vide, ni que des espaces, 80 caractères au plus ; une liste JSON illisible est vide", () => {
    expect(["", "  ", "木".repeat(81)].map(estCherchable)).toEqual([false, false, false]);
    expect(["木", " a ", ` ${"𠮷".repeat(80)} `].map(estCherchable)).toEqual([true, true, true]);
    expect([null, "{", "du texte", '["a","",3]', ["b"]].map(listeDeNoms)).toEqual([[], [], [], ["a"], ["b"]]);
  });
});

describe("l'adresse", () => {
  it.each([" a ", "\u00a0沉香\u3000", "\tعود\n"])("les espaces de bord tombent, dans l'adresse écrite comme dans l'adresse lue : %j", q => {
    expect(adresseDeLaRecherche(q)).toBe(adresseDeLaRecherche(q.trim()));
    expect(lireRecherche(`?q=${encodeURIComponent(q)}`).q).toBe(q.trim());
    expect(lireRecherche("?q=%20%20").q).toBeNull();
  });
  it.each([HAN, ARABE, "Lígnum  fictum", "a+b & c#d %41", '<"x">'])("la graphie y reste intacte : %s", q => {
    const adresse = adresseDeLaRecherche(q, "où ? & quand");
    expect(lireRecherche(new URL(`http://x.test${adresse}`).search)).toEqual({ q, question: "où ? & quand" });
  });
  it("la question suit d'une vue à l'autre, coupée à 200 caractères, et n'entre pas dans la demande au serveur", () => {
    const s = lireSelection(`question=${encodeURIComponent("木".repeat(210))}&rendu=dossier`, { type: "plante", id: 7 });
    expect([...s.question!].length).toBe(200);
    expect(s.rendu).toBe("dossier");
    const m = selectionDArrivee(s, { type: "molécule", id: 3 }, CLES_DES_CATEGORIES);
    expect([m.question, m.rendu]).toEqual([s.question, "graphe"]);
    expect(adresseDeLaSelection(m)).toContain("question=木");
    expect(demandeDeLaSelection(s)).toEqual(demandeDeLaSelection(selectionParDefaut(s.centre)));
    expect(lireSelection("rendu=dossier", { type: "molécule", id: 3 }).rendu).toBe("graphe");
  });
  it("passer du dossier à la liste ne change que « rendu »", () => {
    const s = { ...selectionParDefaut({ type: "plante", id: 7 } as const), sigles: ["L" as const], question: "q" };
    expect(ecrireSelection({ ...s, rendu: "dossier" }).split("&").filter(x => x !== "rendu=dossier").join("&")).toBe(ecrireSelection(s));
  });
  it("le Markdown du fil porte la question, une fois tant qu'elle ne change pas", () => {
    const e = (id: number, q: string | null): Etape => ({ type: "plante", id, nom: `O${id}`, adresse: `/plantes/${id}${q ? `?question=${q}` : ""}`, heure: "h", sigles: [] });
    const md = enMarkdown(empiler(empiler(enqueteVide(), e(1, "un"), e(2, "un")), e(2, "un"), e(3, "deux")));
    expect(md.match(/^Ma question : .*$/gm)).toEqual(["Ma question : un", "Ma question : deux"]);
  });
});

describe("le jeu local privé, sur un site d'essai", () => {
  beforeEach(() => {
    process.env.SITE_LECTURE_SEULE = "1";
    process.env.SITE_ACCESS_PASSWORD = "mot de passe inventé";
  });
  afterEach(() => {
    delete process.env.JEU_LOCAL_PRIVE;
    delete process.env.SITE_LECTURE_SEULE;
    delete process.env.SITE_ACCESS_PASSWORD;
    oublierLeJeuLocal();
  });
  it("sans la variable : rien, et rien à dire", () => {
    expect(lireJeuLocal(undefined)).toEqual({ etat: "sans variable", formes: [], message: null });
    expect([formesPriveesDe("plante", P2.A), formesPriveesQuiPortent(HAN_PRIVE)]).toEqual([undefined, undefined]);
  });
  it("absent, illisible : dit, sans une ligne du fichier", () => {
    expect(lireJeuLocal("/nulle/part/essai.json")).toMatchObject({ etat: "absent", formes: [] });
    for (const contenu of [`{ ${HAN_PRIVE}`, `"${HAN_PRIVE}"`, JSON.stringify({ format: "autre/1", formes: formesPrivees })]) {
      const f = ecrireLeJeuLocal(contenu);
      const lu = lireJeuLocal(f.chemin);
      f.retirer();
      expect(lu).toMatchObject({ etat: "illisible", formes: [] });
      expect(lu.message).not.toContain(HAN_PRIVE);
    }
  });
  it("valide : tel qu'écrit, une ligne par langue, l'écriture détectée seulement si elle manque ; une ligne sans graphie est comptée", () => {
    const f = ecrireLeJeuLocal(JSON.stringify([...formesPrivees, { langue: "x" }]));
    const lu = lireJeuLocal(f.chemin);
    expect(lu.message).toContain("3 forme(s) lue(s), 1 ligne(s)");
    expect(lu.formes[0]).toEqual({ ...formesPrivees[0], detectee: false });
    expect(lu.formes[2]).toMatchObject({ ecriture: "arabe", detectee: true, source: null, cible: null });
    process.env.JEU_LOCAL_PRIVE = f.chemin;
    oublierLeJeuLocal();
    expect(formesPriveesQuiPortent(HAN_PRIVE)!.map(x => x.langue)).toEqual(["chinois classique", "japonais"]);
    expect(formesPriveesDe("plante", P2.A)).toHaveLength(2);
    expect(formesPriveesDe("molécule", P2.A)).toEqual([]);
    expect(pageAvecBandeau("<head></head>")).toContain("+ jeu local privé");
    f.retirer();
  });
  it("aucun fichier *formes*.json n'est suivi par git", () => {
    expect(execFileSync("git", ["ls-files", "--", ":(icase,glob)**/*formes*.json"], { encoding: "utf8" })).toBe("");
    expect(execFileSync("git", ["check-ignore", "mes-formes-privees.json"], { encoding: "utf8" }).trim()).toBe("mes-formes-privees.json");
  });
});

describe("le dossier", () => {
  const m = (type: string, id: number, details: Record<string, string>, table: string, reste: Partial<MarqueBrute> = {}): MarqueBrute => ({
    type, id, nom: `${type} ${id}`, adresse: null, details: Object.entries(details).map(([cle, valeur]) => ({ cle, libelle: cle, valeur })), dansLaVue: true, lignes: [{ table, ligne: String(id), provenance: "B", temoin: null }], ...reste,
  });
  const contenu: Record<string, MarqueBrute[]> = {
    "contient:sortant:molécule": [m("molécule", 1, { source: "LOTUS" }, "plant_molecules", { aussiSurLeTaxon: true }), m("molécule", 2, { source: "LOTUS" }, "plant_molecules"), m("molécule", 3, {}, "plant_molecules"), m("molécule", 4, {}, "litterature_liens")],
    "issue_de:entrant:matière": [m("matière", 5, { categorie: "teinture" }, "raw_materials"), m("matière", 6, {}, "raw_materials")],
    terroirs: [m("terroir", 7, {}, "plant_terroirs")],
    "porte_sur:entrant:énoncé": [m("énoncé", 8, {}, "rapprochements_proposes"), m("énoncé", 9, {}, "rapprochements_proposes")],
  };
  const spec = (limite = 400) =>
    assemblerRelations({
      instantane: "2026-12-28T10:00:00.000Z",
      centre: { type: "plante", id: 1, nom: "Essai", nomLatin: null, nature: "matière", adresse: "/plantes/1" },
      groupes: CATEGORIES.plante.map(c => ({ ...c, marques: contenu[c.cle] ?? [], ...(c.cle === "noms" ? { liste: { total: 2, phrase: "2 formes", elements: [] }, formes: [] } : {}) })),
      articles: new Map(), categories: [], limite, offset: 0, garder: () => true,
      regles: { convention: "", disposition: "", couchesCalculees: [], plafonds: [], sansDate: [] },
    });

  it("les mêmes comptes que la liste, groupe par groupe, et la somme des sous-listes", () => {
    const s = spec();
    const lecture = lireRelations(s, etatInitial(s));
    const d = rangerLeDossier(lecture.groupes);
    const groupes = d.niveaux.flatMap(n => n.groupes);
    for (const g of groupes) {
      expect(g.total, g.cle).toBe(lecture.groupes.find(x => x.groupe.cle === g.cle)!.groupe.total);
      expect(g.sousListes.reduce((t, x) => t + x.total, 0), g.cle).toBe(g.total);
    }
    const rendus = [...groupes.map(g => [g.cle, g.total]), ...d.ailleurs.map(a => [a.cle, a.total])].filter(([, n]) => n).sort();
    expect(rendus).toEqual(lecture.groupes.filter(g => g.dessine && g.groupe.total).map(g => [g.groupe.cle, g.groupe.total]).sort());
  });
  it("par source, par catégorie, avec la trace du taxon ; ce qui manque se dit", () => {
    const s = spec();
    const d = rangerLeDossier(lireRelations(s, etatInitial(s)).groupes);
    const de = (cle: string) => d.niveaux.find(n => n.cle === cle)!.groupes.find(g => g.total)!;
    expect(de("molécules").sousListes.map(x => [x.titre, x.total, x.aussiSurLeTaxon])).toEqual([["LOTUS", 2, 1], [NOTICE_SEULE, 1, 0], [SANS_SOURCE, 1, 0]]);
    expect(de("préparations").sousListes.map(x => x.titre)).toEqual([SANS_CATEGORIE, "teinture"]);
  });
  it("un groupe coupé dit « au moins » dans ses sous-listes ; un énoncé non public n'est ni montré ni compté", () => {
    const court = spec(1);
    const mol = rangerLeDossier(lireRelations(court, etatInitial(court)).groupes).niveaux.find(n => n.cle === "molécules")!.groupes[0];
    expect([mol.total, mol.auMoins, mol.sousListes[0].total, mol.sousListes[0].auMoins]).toEqual([4, false, 1, true]);
    const s = spec();
    s.groupes.find(g => g.cle === "porte_sur:entrant:énoncé")!.marques[0].prive = true;
    const e = rangerLeDossier(lireRelations(s, etatInitial(s)).groupes).niveaux.find(n => n.cle === "énoncés")!.groupes[0];
    expect([e.total, e.sousListes[0].marques.map(x => x.marque.id)]).toEqual([1, [9]]);
  });
  it("l'export JSON ne porte jamais le jeu local", () => {
    const s = { ...spec(), jeuLocal: [{ graphie: HAN_PRIVE } as never] };
    expect(exporterExploration(s, selectionParDefaut({ type: "plante", id: 1 }))).not.toContain(HAN_PRIVE);
  });
});
