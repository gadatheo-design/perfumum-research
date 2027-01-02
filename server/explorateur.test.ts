/**
 * Lot X1 : l'explorateur, sans base ni navigateur (données inventées). Le codec de l'adresse, les
 * types d'objet, le graphe rayonnant, le second saut, la lecture partagée par les rendus.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CATEGORIES, CLES_DES_CATEGORIES } from "../shared/categories";
import { CONVENTION } from "../shared/echelles";
import { TYPES_DE_LA_VUE } from "../shared/pourquoi";
import { TYPES_D_OBJET } from "../shared/relations";
import { OBJETS, adresseDUnObjet, libelleDUnObjet } from "../shared/objets";
import {
  RELATIONS_A_SUIVRE,
  TYPES_DE_CENTRE,
  adresseDeLaSelection,
  demandeDeLaSelection,
  ecrireSelection,
  exporterExploration,
  lireCentre,
  lireExportDExploration,
  lireSelection,
  relationsComparables,
  renduParDefaut,
  selectionDArrivee,
  selectionParDefaut,
  typeDeLaCle,
  type Selection,
} from "../shared/exploration";
import type { LigneBrute, MarqueBrute } from "../shared/dessin/assembler";
import { appliquer, apresRetraitDesRelations, empreinteDe, etatInitial, lireRelations, reafficher } from "../shared/dessin/etat";
import { exporterSvg } from "../shared/dessin/export";
import { OBJETS_DESSINES_DU_SECOND_SAUT, REGLE_DU_GRAPHE, descriptionDuGraphe, dessinerGraphe } from "../shared/dessin/graphe";
import { dessinerFrise } from "../shared/dessin/frise";
import { dessinerPortrait } from "../shared/dessin/portrait";
import { MARQUES_DEVELOPPEES_MAX, OBJETS_DU_SECOND_SAUT_MAX, assemblerRelations, portraitDesRelations, rangerSecondSaut, type CheminDuSecondSaut } from "../shared/dessin/relations";
import type { SpecRelations, TypeDeCentre } from "../shared/dessin/spec";
import type { Provenance } from "../shared/provenance";

const MOLECULES = "contient:sortant:molécule";
const PLANTES = "contient:entrant:plante";

const ligne = (provenance: Provenance, temoin: number | null = null, table = "plant_molecules"): LigneBrute => ({ table, ligne: `${provenance}${temoin ?? ""}`, provenance, temoin });
const marque = (type: string, id: number, nom: string, lignes: LigneBrute[]): MarqueBrute => ({ type, id, nom, adresse: adresseDUnObjet(type, id), details: [], dansLaVue: true, lignes });

/** Une plante inventée : des molécules, un terroir, deux articles, une couche calculée ; le reste est vide. */
function spec(molecules = 14, limite = 400): SpecRelations {
  const contenu: Record<string, MarqueBrute[]> = {
    [MOLECULES]: Array.from({ length: molecules }, (_, i) => marque("molécule", i + 1, `Corps ${i + 1}`, i === 0 ? [ligne("V", 91), ligne("L", 92)] : i === 1 ? [ligne("L", 92)] : [ligne("B")])),
    terroirs: [marque("terroir", 5, "Terroir inventé", [ligne("B", null, "plant_terroirs")])],
    recettes_nommant: [marque("recette", 8, "Recette <inventée> & cie", [ligne("D", null, "recettes")])],
    "traite_de:entrant:article": [marque("article", 91, "Premier article", [ligne("B", 91, "bibliography_entity_links")])],
  };
  return assemblerRelations({
    instantane: "2026-12-25T10:00:00.000Z",
    centre: { type: "plante", id: 7, nom: "Herbe d'essai", nomLatin: null, nature: "espèce", adresse: "/plantes/7" },
    groupes: CATEGORIES.plante.map(c => ({ ...c, marques: contenu[c.cle] ?? [] })),
    articles: new Map([[91, { annee: 1990, titre: "Premier article", revue: null }], [92, { annee: null, titre: "Second article", revue: null }]]),
    regles: { convention: "essai", disposition: REGLE_DU_GRAPHE, couchesCalculees: ["recettes_nommant"], plafonds: [], sansDate: [] },
    categories: [],
    limite,
    offset: 0,
    garder: () => true,
  });
}

/** La même, avec un second saut de n plantes. */
function avecSecondSaut(n: number): SpecRelations {
  const s = spec();
  const chemins: CheminDuSecondSaut[] = Array.from({ length: n }, (_, i) => ({ premier: `${MOLECULES}|molécule:${(i % 14) + 1}`, siglePremier: "B", type: "plante", id: 100 + i, sigle: "B" }));
  const r = rangerSecondSaut(chemins, (_t, id) => ({ nom: `Voisine ${id}`, adresse: `/plantes/${id}` }), new Set(chemins.map(c => c.premier)));
  return { ...s, second: { categorie: MOLECULES, relation: PLANTES, phrase: `${r.total} plantes atteintes par 14 molécules`, developpees: { nombre: 14, total: 14 }, ...r } };
}

const dessinees = (svg: string) => [...svg.matchAll(/data-marque="([^"]+)"/g)].map(m => m[1]);

describe("l'adresse", () => {
  const complete: Selection = {
    centre: { type: "plante", id: 7 },
    categories: [MOLECULES, "traite_de:entrant:article"],
    sigles: ["V", "L", "B"],
    profondeur: 2,
    developper: { categorie: MOLECULES, relation: PLANTES },
    // Lot X2d : le graphe est le rendu par défaut d'une plante ; la frise, elle, s'écrit.
    rendu: "frise",
    lecture: { version: 1, masques: { marques: [`${MOLECULES}|molécule:3`], groupes: ["terroirs"], temoins: [92] }, exclus: { temoins: [91], sigles: ["H"], couches: ["fiches_equivalentes", "traditions_nommant"] }, historique: [] },
    epingles: [{ type: "plante", id: 12 }, { type: "fil narratif", id: "un-fil" }],
    depuis: "2026-12-20",
    comparaison: { a: { type: "plante", id: 7 }, b: { type: "plante", id: 8 }, relation: "molécule", suivi: { type: "molécule", id: 3 } },
    fiche: null,
    question: "Quel nom, ici & là ?",
  };

  it("aller-retour d'une sélection complète, et la même adresse deux fois", () => {
    const q = ecrireSelection(complete);
    expect(q).toBe(
      "cat=contient:sortant:molécule,traite_de:entrant:article&sig=V,L,B&prof=2&dev=contient:sortant:molécule>contient:entrant:plante&rendu=frise&ex=t91,sH&al=recettes_nommant&masq=mcontient:sortant:molécule|molécule:3,gterroirs,t92&ep=plante:12,fil%20narratif:un-fil&depuis=2026-12-20&cmp=plante:7|plante:8&rel=molécule&suivi=molécule:3&question=Quel%20nom,%20ici%20%26%20là%20?"
    );
    expect(lireSelection(q, complete.centre)).toEqual(complete);
    expect(lireSelection(encodeURI(q).replace(/%25/g, "%"), complete.centre)).toEqual(complete);
    expect(lireSelection(new URL(`http://x.test${adresseDeLaSelection(complete)}`).search, complete.centre)).toEqual(complete);
  });

  it("une adresse vide est la sélection par défaut, et l'inverse, pour chaque centre", () => {
    for (const type of ["plante", "molécule", "article", "énoncé", "lieu-période"] as const) {
      const defaut = selectionParDefaut({ type, id: 3 });
      expect(ecrireSelection(defaut)).toBe("");
      expect(lireSelection("", defaut.centre)).toEqual(defaut);
    }
    expect(selectionParDefaut({ type: "plante", id: 3 })).toMatchObject({ sigles: ["V", "L", "B", "H"], profondeur: 1, rendu: "graphe", categories: [], depuis: null });
  });

  // ——— Lot X2d : le rendu par défaut dépend du centre ———

  it("lot X2d : une plante et une molécule s'ouvrent sur le graphe ; un article, un énoncé, un lieu-période sur la liste", () => {
    expect(renduParDefaut("plante")).toBe("graphe");
    expect(renduParDefaut("molécule")).toBe("graphe");
    for (const type of ["article", "énoncé", "lieu-période"] as const) expect(renduParDefaut(type), type).toBe("liste");
    for (const type of ["plante", "molécule", "article", "énoncé", "lieu-période"] as const) {
      const defaut = selectionParDefaut({ type, id: 3 });
      expect(defaut.rendu, type).toBe(renduParDefaut(type));
      // La sélection par défaut ne s'écrit pas : la lecture d'une fiche ouverte pour autre chose attend toujours.
      expect(ecrireSelection(defaut), type).toBe("");
      expect(lireSelection("", defaut.centre).rendu, type).toBe(renduParDefaut(type));
    }
  });

  it("lot X2d : une plante en liste s'écrit « rendu=liste » et se relit en liste ; en graphe, elle ne s'écrit pas ; un article ne change pas", () => {
    for (const type of ["plante", "molécule"] as const) {
      const centre = { type, id: 7 };
      const enListe = { ...selectionParDefaut(centre), rendu: "liste" as const };
      expect(ecrireSelection(enListe), type).toBe("rendu=liste");
      expect(lireSelection("rendu=liste", centre).rendu, type).toBe("liste");
      expect(adresseDeLaSelection(enListe, true)).toBe(`/explorer?centre=${type}:7&rendu=liste`);
      const enGraphe = { ...selectionParDefaut(centre), rendu: "graphe" as const };
      expect(ecrireSelection(enGraphe), type).toBe("");
      expect(lireSelection("", centre).rendu, type).toBe("graphe");
      // Une adresse d'avant, qui porte « rendu=graphe », se lit comme avant ; réécrite, elle perd la clé.
      expect(lireSelection("rendu=graphe", centre).rendu, type).toBe("graphe");
      expect(ecrireSelection(lireSelection("rendu=graphe", centre), "rendu=graphe"), type).toBe("");
      // Un rendu inconnu, ou qui n'existe pas pour ce centre, vaut le rendu par défaut.
      expect(lireSelection("rendu=nuage", centre).rendu, type).toBe("graphe");
    }
    expect(lireSelection("rendu=dossier", { type: "molécule", id: 7 }).rendu).toBe("graphe");
    for (const type of ["article", "énoncé", "lieu-période"] as const) {
      const centre = { type, id: 7 };
      expect(ecrireSelection({ ...selectionParDefaut(centre), rendu: "liste" }), type).toBe("");
      expect(ecrireSelection({ ...selectionParDefaut(centre), rendu: "graphe" }), type).toBe("rendu=graphe");
      expect(lireSelection("", centre).rendu, type).toBe("liste");
      expect(lireSelection("rendu=liste", centre).rendu, type).toBe("liste");
      expect(lireSelection("rendu=graphe", centre).rendu, type).toBe("graphe");
    }
  });

  it("lot X2d : à l'arrivée, un rendu qui n'existe pas pour le centre devient le rendu par défaut de ce centre ; le choix du lecteur suit", () => {
    const plante = { ...selectionParDefaut({ type: "plante", id: 7 }), rendu: "dossier" as const };
    expect(selectionDArrivee(plante, { type: "molécule", id: 3 }, CLES_DES_CATEGORIES).rendu).toBe("graphe");
    expect(selectionDArrivee(plante, { type: "article", id: 3 }, CLES_DES_CATEGORIES).rendu).toBe("liste");
    expect(selectionDArrivee({ ...plante, rendu: "portrait" }, { type: "énoncé", id: 3 }, CLES_DES_CATEGORIES).rendu).toBe("liste");
    // Un rendu qui existe à l'arrivée est gardé, et s'écrit s'il n'est pas celui du centre.
    const enListe = selectionDArrivee({ ...plante, rendu: "liste" }, { type: "molécule", id: 3 }, CLES_DES_CATEGORIES);
    expect(enListe.rendu).toBe("liste");
    expect(adresseDeLaSelection(enListe)).toBe("/molecules/3?rendu=liste&fiche=plante:7");
    const enGraphe = selectionDArrivee({ ...plante, rendu: "graphe" }, { type: "article", id: 3 }, CLES_DES_CATEGORIES);
    expect(enGraphe.rendu).toBe("graphe");
    expect(adresseDeLaSelection(enGraphe)).toBe("/articles/3?rendu=graphe");
    expect(adresseDeLaSelection(selectionDArrivee({ ...plante, rendu: "graphe" }, { type: "molécule", id: 3 }, CLES_DES_CATEGORIES))).toBe("/molecules/3?fiche=plante:7");
  });

  it("lot X2d : une seule fonction dit le rendu par défaut ; le codec n'écrit « liste » nulle part comme valeur par défaut", () => {
    const source = fs.readFileSync(path.join(import.meta.dirname, "..", "shared", "exploration.ts"), "utf8");
    const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    // « liste » ne s'écrit que dans la liste des rendus et dans la fonction du rendu par défaut.
    const lignes = code.split("\n").filter(l => l.includes('"liste"'));
    expect(lignes.length).toBe(2);
    expect(lignes[0]).toContain("export const RENDUS = ");
    expect(lignes[1]).toContain("export const renduParDefaut = ");
    // Le rendu de la corolle est celui des centres qu'elle sait dessiner.
    expect(TYPES_DE_CENTRE.filter(t => renduParDefaut(t) === "graphe")).toEqual(["plante", "molécule"]);
  });

  it("ce qui n'est pas reconnu est ignoré", () => {
    const c = { type: "molécule", id: 3 } as const;
    expect(lireSelection("cat=<b>,%00&sig=Z,D&prof=9&dev=a>b&rendu=portrait&ex=t-1,sZ,x&al=rien&masq=msansbarre,t0&ep=inconnu:4,plante:&depuis=2026-02-31&autre=1", c)).toEqual(selectionParDefaut(c));
    expect(lireSelection("sig=aucun", c).sigles).toEqual([]);
    expect(lireCentre("plante:12")).toEqual({ type: "plante", id: 12 });
    for (const t of [null, "", "plante", "plante:0", "plante:1e3", "recette:4", "plante:1:2"]) expect(lireCentre(t), String(t)).toBeNull();
  });

  it("garde les autres paramètres de la page ; plein écran, le centre est dans l'adresse", () => {
    expect(ecrireSelection({ ...selectionParDefaut({ type: "plante", id: 7 }), rendu: "frise" }, "?onglet=terroirs&rendu=graphe")).toBe("onglet=terroirs&rendu=frise");
    expect(adresseDeLaSelection(selectionParDefaut({ type: "plante", id: 7 }), true)).toBe("/explorer?centre=plante:7");
    expect(adresseDeLaSelection(selectionParDefaut({ type: "énoncé", id: 7 }))).toBe("/enonces/7");
  });

  it("ouvrir un objet : mêmes sigles et profondeur, les catégories qui existent, une lecture neuve", () => {
    const m = selectionDArrivee({ ...complete, rendu: "portrait" }, { type: "molécule", id: 3 }, CLES_DES_CATEGORIES);
    expect(m).toMatchObject({ categories: ["traite_de:entrant:article"], sigles: ["V", "L", "B"], profondeur: 2, developper: null, rendu: "graphe", depuis: "2026-12-20", epingles: complete.epingles });
    expect(m.lecture).toEqual(selectionParDefaut({ type: "molécule", id: 3 }).lecture);
    expect(selectionDArrivee({ ...complete, categories: ["terroirs"] }, { type: "article", id: 3 }, CLES_DES_CATEGORIES).categories).toEqual([]);
  });

  it("deux fiches de types différents se comparent par ce qu'elles ont en commun", () => {
    expect(relationsComparables("plante", "molécule")).toEqual(["article", "énoncé"]);
    expect(relationsComparables("article", "énoncé")).toEqual(["molécule", "plante", "axe"]);
    expect(relationsComparables("plante", "terroir")).toEqual([]);
    expect(lireSelection("cmp=plante:7|molécule:7&rel=molécule", complete.centre).comparaison).toMatchObject({ relation: "article" });
  });

  it("une adresse d'avant qui nomme les axes d'un thème mène au groupe des axes", () => {
    expect(lireSelection("cat=axes_par_theme", { type: "énoncé", id: 1 }).categories).toEqual(["porte_sur:sortant:axe"]);
  });

  it("la comparaison : illisible, elle est ignorée ; une relation inconnue vaut « molécule »", () => {
    const c = complete.centre;
    for (const q of ["cmp=plante:7", "cmp=plante:7|plante:7", "cmp=plante:7|terroir:8", "cmp=plante:7|plante:8|plante:9", "cmp=plante:x|plante:8"]) expect(lireSelection(q, c).comparaison, q).toBeNull();
    expect(lireSelection("cmp=plante:7|plante:8&rel=odeur&suivi=plante:4", c).comparaison).toEqual({ a: { type: "plante", id: 7 }, b: { type: "plante", id: 8 }, relation: "molécule", suivi: null });
  });

  it("changer de rendu ne change que « rendu » dans l'adresse", () => {
    const cles = (r: Selection["rendu"]) => ecrireSelection({ ...complete, rendu: r }).split("&").filter(p => !p.startsWith("rendu="));
    expect(cles("liste")).toEqual(cles("graphe"));
  });

  it("un lieu-période n'a que l'explorateur, qui se relit", () => {
    const a = adresseDeLaSelection({ ...selectionParDefaut({ type: "lieu-période", id: 6 }), rendu: "graphe" });
    expect(a).toBe("/explorer?centre=lieu-période:6&rendu=graphe");
    expect(lireCentre(new URL(`http://x.test${a}`).searchParams.get("centre"))).toEqual({ type: "lieu-période", id: 6 });
  });

  it("aucun objet non public dans une adresse : ni pour un visiteur, ni pour l'administration ; P et N pour elle seule", () => {
    const nonPublics = new Set(["plante:8", "molécule:3", "plante:12"]);
    const s: Selection = { ...complete, sigles: ["V", "P"], epingles: [...complete.epingles, { type: "document", id: 5 }] };
    for (const admin of [false, true]) {
      const q = ecrireSelection(s, "", { admin, nonPublics });
      for (const interdit of ["plante:8", "plante:12", "document", "molécule|molécule:3"]) expect(q, interdit).not.toContain(interdit);
      expect(q).not.toContain("cmp=");
      expect(q.includes("sig=V,P")).toBe(admin);
    }
    expect(ecrireSelection(s)).not.toContain("document");
  });

  it("la comparaison suit vers une plante, une molécule, un article ; jamais vers un énoncé ni un lieu-période", () => {
    const vers = (type: Selection["centre"]["type"], s = complete) => selectionDArrivee(s, { type, id: 3 }, CLES_DES_CATEGORIES);
    for (const t of ["plante", "molécule", "article"] as const) expect(vers(t).comparaison, t).toEqual(complete.comparaison);
    for (const t of ["énoncé", "lieu-période"] as const) expect(vers(t).comparaison, t).toBeNull();
    expect(vers("molécule").fiche).toBe(7);
    expect(vers("article").fiche).toBeNull();
  });

  it("la demande au serveur ne porte ni rendu, ni lecture, ni épingles", () => {
    expect(Object.keys(demandeDeLaSelection(complete)).sort()).toEqual(["categories", "centre", "depuis", "developper", "fiche", "limite", "profondeur", "sigles"]);
  });
});

describe("les types d'objet et les catégories", () => {
  it("tout type que la vue, le portrait et les énoncés rendent est déclaré", () => {
    const attendus = new Set<string>([...TYPES_DE_LA_VUE, ...TYPES_D_OBJET, ...CONVENTION.map(l => l.typeLie).filter(t => t !== "—"), "lieu-période", "axe", "thème"]);
    for (const c of Object.values(CATEGORIES).flat()) if (c.cle.includes(":")) attendus.add(typeDeLaCle(c.cle));
    for (const t of attendus) expect(OBJETS[t], t).toBeDefined();
  });

  it("les deux sens de « matière » sont distingués", () => {
    expect(libelleDUnObjet("matière")).toBe("préparation");
    expect(libelleDUnObjet("plante", 1, "matière")).toBe("matière (fiche plante)");
    expect(libelleDUnObjet("plante", 2)).toBe("plantes");
  });

  it("chaque catégorie de marques dit son absence ; les clés sont uniques ; les relations à suivre partent d'un type déclaré", () => {
    for (const [type, l] of Object.entries(CATEGORIES)) {
      expect(new Set(l.map(c => c.cle)).size, type).toBe(l.length);
      for (const c of l) if (c.genre === "marques") expect(c.absence, `${type} ${c.cle}`).toBeTruthy();
    }
    for (const [type, l] of Object.entries(RELATIONS_A_SUIVRE)) {
      expect(OBJETS[type]).toBeDefined();
      for (const r of l) expect(OBJETS[typeDeLaCle(r)], r).toBeDefined();
    }
    expect(CLES_DES_CATEGORIES.plante).toContain("terroirs");
  });
});

describe("le graphe rayonnant", () => {
  it("la même chaîne pour la même spécification et le même état, aux trois tailles", () => {
    const s = avecSecondSaut(30);
    const avant = JSON.stringify(s);
    for (const t of ["vignette", "figure", "planche", 600] as const) {
      const a = dessinerGraphe(s, t);
      expect(a.startsWith("<svg")).toBe(true);
      expect(dessinerGraphe(structuredClone(s), t)).toBe(a);
      expect(a).not.toMatch(/NaN|undefined|Infinity/);
    }
    expect(dessinerGraphe(s, "vignette")).not.toContain("<text");
    expect(JSON.stringify(s)).toBe(avant);
  });

  it("une marque par objet, un anneau par catégorie, un arc hachuré et une phrase par catégorie vide", () => {
    const s = spec();
    const svg = dessinerGraphe(s);
    const cles = dessinees(svg);
    expect(cles).toHaveLength(16); // quatorze molécules, un terroir, un article
    expect(new Set(cles).size).toBe(16);
    expect([...svg.matchAll(/data-anneau="([^"]+)"/g)].map(m => m[1])).toEqual([MOLECULES, "traite_de:entrant:article", "terroirs"]);
    const vides = s.groupes.filter(g => g.genre === "marques" && !g.calculee && g.total === 0);
    expect([...svg.matchAll(/data-absence="/g)]).toHaveLength(vides.length);
    expect(svg).toContain("aucun chimiotype");
    expect(svg).toContain(REGLE_DU_GRAPHE.slice(0, 26));
    expect(svg).toContain("Terroir inventé");
  });

  it("la couche calculée est éteinte ; allumée, elle se dit non établie", () => {
    const s = spec();
    expect(dessinees(dessinerGraphe(s))).not.toContain("recettes_nommant|recette:8");
    const svg = dessinerGraphe(s, "figure", appliquer(s, etatInitial(s), { action: "reinclure", cible: { genre: "couche", cle: "recettes_nommant" } }));
    expect(dessinees(svg)).toContain("recettes_nommant|recette:8");
    expect(svg).toContain("calculé, non établi");
    expect(svg).toContain("Recette &lt;inventée&gt; &amp; cie");
  });

  it("au-delà de ce que l'anneau porte : « et N autres », cliquable, et aucun objet perdu dans le compte", () => {
    const s = spec(3000, 3000);
    // La limite du serveur (400) s'applique : le reste est dans le segment.
    const svg = dessinerGraphe(s, 420);
    const n = dessinees(svg).filter(c => c.startsWith(MOLECULES)).length;
    expect(svg).toContain(`data-autres="${MOLECULES}"`);
    expect(svg).toContain(`et ${3000 - n} autres`);
  });

  it("un axe dit sa voie et ses chemins", () => {
    const s = spec(3);
    const sans = dessinerGraphe(s);
    expect(sans).not.toContain("data-voie");
    Object.assign(s.groupes.find(g => g.cle === MOLECULES)!.marques.find(m => m.id === 3)!, { voie: "thème", chemins: ["thème Z1", "thème Z2"] });
    for (const t of ["figure", "planche"] as const) {
      const svg = dessinerGraphe(s, t);
      expect(svg.match(/data-voie="thème"/g)).toHaveLength(1);
      expect(svg).toContain("voie : thème (thème Z1 ; thème Z2)");
    }
    expect(dessinees(dessinerGraphe(s))).toEqual(dessinees(sans));
  });

  it("une marque sans appui est hachurée", () => {
    const s = spec();
    const svg = dessinerGraphe(s, "figure", appliquer(s, etatInitial(s), { action: "exclure", cible: { genre: "temoin", id: 92 } }));
    expect([...svg.matchAll(/data-sans-appui="1"/g)]).toHaveLength(1);
  });

  it("le second saut : un compte par objet atteint, quarante dessinés, aucun lien entre eux", () => {
    const s = avecSecondSaut(70);
    const svg = dessinerGraphe(s);
    expect([...svg.matchAll(/data-second="/g)]).toHaveLength(OBJETS_DESSINES_DU_SECOND_SAUT);
    expect(svg).toContain("et 30 autres");
    expect([...svg.matchAll(/data-filets="/g)].length).toBeLessThanOrEqual(OBJETS_DESSINES_DU_SECOND_SAUT);
  });

  it("aucun « var( » après export", () => {
    const svg = exporterSvg(dessinerGraphe(avecSecondSaut(70), "planche"));
    expect(svg).not.toContain("var(");
    expect(svg).toContain("Annexe : les lignes de la figure");
  });

  it("aucun moteur de forces, aucun hasard", async () => {
    const { readFileSync } = await import("node:fs");
    for (const f of ["shared/dessin/graphe.ts", "shared/dessin/relations.ts", "client/src/components/Explorateur.tsx"]) expect(readFileSync(f, "utf8"), f).not.toMatch(/Math\.random|d3-force|forceSimulation|react-force-graph/);
  });

  it("un export JSON redessine la même figure", () => {
    const s = avecSecondSaut(12);
    const selection = { ...selectionParDefaut({ type: "plante", id: 7 }), rendu: "graphe" as const, lecture: appliquer(s, etatInitial(s), { action: "exclure", cible: { genre: "temoin", id: 91 } }) };
    const relu = lireExportDExploration(exporterExploration(s, selection));
    expect(dessinerGraphe(relu.spec, "planche", relu.selection.lecture)).toBe(dessinerGraphe(s, "planche", selection.lecture));
    expect(() => lireExportDExploration("{}")).toThrow();
  });
});

describe("la lecture partagée", () => {
  it("la liste, le graphe et la frise comptent pareil", () => {
    const s = spec();
    const etat = appliquer(s, etatInitial(s), { action: "exclure", cible: { genre: "temoin", id: 92 } });
    const l = lireRelations(s, etat);
    expect(descriptionDuGraphe(l)).toMatch(/^3 groupes, 15 marques, 1 témoin ; /);
    expect(l).toMatchObject({ avecAppui: 15, sansAppui: 1 });
    expect(dessinees(dessinerGraphe(s, "figure", etat))).toHaveLength(l.avecAppui + l.sansAppui);
    expect(dessinerFrise(s, "figure", etat)).toContain("data-temoin");
  });

  it("le portrait tiré de la même spécification a la même empreinte, dans chaque état", () => {
    const s = spec();
    const p = portraitDesRelations(s);
    let a = etatInitial(s);
    let b = etatInitial(p);
    // Les fiches peut-être équivalentes ne sont à aucune échelle : le portrait ne les dessine pas.
    expect(b.exclus.couches).toEqual(a.exclus.couches.filter(c => c !== "fiches_equivalentes"));
    for (const commande of [
      { action: "exclure", cible: { genre: "temoin", id: 92 } },
      { action: "masquer", cible: { genre: "groupe", cle: "terroirs" } },
      { action: "exclure", cible: { genre: "sigle", sigle: "B" } },
      { action: "reinclure", cible: { genre: "couche", cle: "recettes_nommant" } },
    ] as const) {
      a = appliquer(s, a, commande);
      b = appliquer(p, b, commande);
      expect(empreinteDe(s, a)).toBe(empreinteDe(p, b));
      expect(dessinerPortrait(p, "figure", a)).toBe(dessinerPortrait(p, "figure", b));
    }
    const r = reafficher(s, a);
    expect(r.identique).toBe(true);
  });

  it("après un retrait : ce qui perd son appui, groupe par groupe", () => {
    const s = spec();
    const e0 = etatInitial(s);
    const e1 = appliquer(s, e0, { action: "exclure", cible: { genre: "temoin", id: 92 } });
    const r = apresRetraitDesRelations(s, lireRelations(s, e0), lireRelations(s, e1));
    expect(r.touchees.map(t => [t.marque.id, t.appui])).toEqual(expect.arrayContaining([[2, false], [1, true]]));
  });
});

describe("le second saut", () => {
  it("compte par objet atteint, sigle le plus faible du chemin, tri par nombre puis par nom", () => {
    const c = (premier: string, id: number, siglePremier: Provenance, sigle: Provenance): CheminDuSecondSaut => ({ premier, siglePremier, type: "plante", id, sigle });
    const r = rangerSecondSaut([c("a", 1, "V", "B"), c("b", 1, "V", "L"), c("a", 2, "P", "V"), c("a", 3, "B", "B"), c("a", 3, "B", "B")], (_t, id) => ({ nom: { 1: "Zeste", 2: "Baie", 3: "Aune" }[id]!, adresse: null }), new Set(["a"]));
    expect(r.objets.map(o => [o.nom, o.n, o.sigle])).toEqual([["Zeste", 2, "L"], ["Aune", 1, "B"], ["Baie", 1, "P"]]);
    expect(r.objets[0].via).toEqual([{ cle: "a" }]);
  });

  it("quatre cents objets rendus au plus, avec le total", () => {
    const r = rangerSecondSaut(Array.from({ length: 900 }, (_, i) => ({ premier: "a", siglePremier: "B" as const, type: "plante", id: i + 1, sigle: "B" as const })), (_t, id) => ({ nom: `Plante ${id}`, adresse: null }), new Set(["a"]));
    expect(r).toMatchObject({ total: 900 });
    expect(r.objets).toHaveLength(OBJETS_DU_SECOND_SAUT_MAX);
    expect(MARQUES_DEVELOPPEES_MAX).toBe(40);
  });
});

it("chaque centre a une spécification dessinable, même vide", () => {
  for (const type of Object.keys(CATEGORIES) as TypeDeCentre[]) {
    const s = assemblerRelations({ ...({ instantane: "2026-12-25T10:00:00.000Z", articles: new Map(), categories: [], limite: 100, offset: 0, garder: () => true } as const), centre: { type, id: 1, nom: "Vide", nomLatin: null, nature: "essai", adresse: "/x" }, groupes: CATEGORIES[type].map(c => ({ ...c, marques: [] })), regles: { convention: "", disposition: "", couchesCalculees: [], plafonds: [], sansDate: [] } });
    expect(dessinerGraphe(s)).toContain("Aucune marque à dessiner");
    if (type !== "plante") expect(() => portraitDesRelations(s)).toThrow();
  }
});
