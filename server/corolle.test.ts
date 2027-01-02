/**
 * Lot X2 : la corolle, sans base ni navigateur (spécifications inventées, server/test-support/
 * corolle-inventee.ts). Quatre cas — petit, dense, une seule marque, aucune marque — aux largeurs
 * 320, 720 et 960. Les numéros sont ceux de la partie 8 du brief.
 */
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  CATEGORIES_D_ARTICLES,
  CERCLES,
  NOMS_D_UN_SECTEUR,
  NOMS_D_UN_SECTEUR_OUVERT,
  NOTE_DES_RANGS,
  PAS_DES_NOMS,
  REGLE_DE_LA_COROLLE,
  TRAITS_SANS_PALIR,
  corolleConvient,
  dessinerCorolle,
  dessinerLeGraphe,
  distanceDe,
  enMarge,
  figureDeLaCorolle,
  marqueLaPlusProche,
  nomDeLaMarque,
  pointDUnePlace,
  regleDeDisposition,
  sceneDeLaCorolle,
  secteurDUnPoint,
  type PlaceDeMarque,
  type SceneDeLaCorolle,
} from "../shared/dessin/corolle";
import {
  AGE_MAX_D_UN_PASSAGE,
  chercherDansLaCorolle,
  dessinerLAttente,
  dessinerLaVisee,
  dessinerLeDepart,
  doux,
  DUREES,
  imageDeDepart,
  imageDUneScene,
  interpolerLesScenes,
  marqueDeLAncienCentre,
  marqueVoisine,
  marquesDesMemesArticles,
  marquesDUnArticle,
  ordreDeParcours,
  pasDeRejeu,
  passageDepuis,
  passageValable,
  phraseDesAnnees,
  phraseDesArticles,
  phraseDesMemesArticles,
  plusCourt,
  pointDuPassage,
  VISEE_VIDE,
  arriveeValable,
  type Passage,
} from "../shared/dessin/corolleVue";
import { appliquer, empreinteAfficheeDe, etatInitial, etendueDesAnnees, lectureJusquEn, lireRelations, type EtatDeLecture } from "../shared/dessin/etat";
import { EXEMPLE_DE_COROLLE } from "../shared/dessin/exemple";
import { exporterSvg } from "../shared/dessin/export";
import { dessinerFrise } from "../shared/dessin/frise";
import { REGLE_DES_ANNEAUX, REGLE_DU_GRAPHE, dessinerGraphe } from "../shared/dessin/graphe";
import { legendeDesSigles } from "../shared/dessin/portrait";
import type { SpecRelations } from "../shared/dessin/spec";
import { TEXTE, largeurDuTexte } from "../shared/dessin/tailles";
import { VARIABLE_FOND, couleur, teinteDe } from "../shared/dessin/teintes";
import { CONTOURS, LISERE, PLEIN_ET_CREUX, epaisseurDuLisere, styleDeLaMarque, styleDeLaMarqueSansAppui } from "../shared/dessin/traits";
import { LecteurDeLaCorolle } from "../client/src/lib/lecteurDeLaCorolle";
import { arriveeAccueillie, arriveeVers, oublierLePassage, passageVers, retenirLArrivee, retenirLePassage } from "../client/src/lib/passage";
import { ARTICLES, CAS, DEVIENT, ENONCES, LARGEURS, MARQUEURS, MOLECULES, PREPARATIONS, RECETTES_NOMMANT, TERROIRS, VARIETES, VIENT_DE, casDense, casEnonces, casMolecule, casPetit, casSature, casTitresLongs, casUneMarque, casVide, cleDEnonce } from "./test-support/corolle-inventee";
import { FausseHorloge, FauxDocument } from "./test-support/faux-dom";

const TAU = Math.PI * 2;
const deg = (d: number) => (d * Math.PI) / 180;
const dessinees = (svg: string) => [...svg.matchAll(/<g data-marque="([^"]+)"/g)].map(m => m[1].replace(/&amp;/g, "&"));
const scene = (spec: SpecRelations, largeur: number, etat?: EtatDeLecture, options = {}) => sceneDeLaCorolle(spec, etat, largeur, options);
const place = (s: SceneDeLaCorolle, cle: string) => s.marques.find(p => p.cle === cle)!;
const parCle = (s: SceneDeLaCorolle) => new Map(s.marques.map(p => [p.cle, p]));
const secteurDe = (s: SceneDeLaCorolle, cle: string) => s.secteurs.find(x => x.cle === cle)!;
/** Le rang d'une marque sur le bord ou sur le cercle « 1 » : 2 r + 0,6. */
const pasDeRang = (p: PlaceDeMarque) => 2 * (p.appui ? p.rayon : p.rayon / 0.7) + 0.6;

/** Le texte d'un dessin, tel qu'on le lit : sans balises ni titres, les lignes du pied réunies. */
const lisible = (svg: string) => svg.replace(/<style>.*?<\/style>/g, "").replace(/<title>.*?<\/title>/g, "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");

/** La distance d'un point à un segment. */
function distanceAuSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const [dx, dy] = [x2 - x1, y2 - y1];
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2)) : 0;
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

describe("1. même entrée, même chaîne", () => {
  for (const cas of CAS)
    it(`${cas.nom} : deux dessins égaux, aux trois tailles et aux trois largeurs`, () => {
      for (const taille of ["vignette", "figure", "planche", ...LARGEURS.map(largeur => ({ nom: "figure" as const, largeur }))] as const) {
        const [a, b] = [dessinerCorolle(cas.spec(), taille), dessinerCorolle(cas.spec(), taille)];
        expect(a).toBe(b);
        expect(a.startsWith("<svg ")).toBe(true);
      }
      expect(dessinerCorolle(cas.spec(), "figure", undefined, { ouvert: MOLECULES, jusque: 1980 })).toBe(dessinerCorolle(cas.spec(), "figure", undefined, { ouvert: MOLECULES, jusque: 1980 }));
    });

  it("la scène ne dépend que de la spécification, de l'état, de la largeur et des options", () => {
    expect(scene(casPetit(), 720)).toEqual(scene(casPetit(), 720));
    expect(scene(casPetit(), 720).decor).not.toBe(scene(casPetit(), 960).decor);
  });
});

describe("la figure et sa scène, calculées une fois", () => {
  it("figureDeLaCorolle rend la chaîne de dessinerCorolle et la scène de sceneDeLaCorolle", () => {
    for (const cas of CAS)
      for (const largeur of LARGEURS) {
        const options = { ouvert: cas.spec().groupes.find(g => g.marques.length)?.cle ?? null, jusque: 1990 };
        const f = figureDeLaCorolle(cas.spec(), largeur, undefined, options);
        expect(f.svg).toBe(dessinerCorolle(cas.spec(), { nom: "figure", largeur }, undefined, options));
        expect(f.scene).toEqual(sceneDeLaCorolle(cas.spec(), undefined, largeur, options));
      }
  });
});

describe("la corolle d'exemple de la page « Lire une figure »", () => {
  it("se dessine, la même à chaque fois, sans recouvrement, avec ses noms en marge à 820 px", () => {
    const taille = { nom: "figure" as const, largeur: 820 };
    expect(dessinerCorolle(EXEMPLE_DE_COROLLE, taille)).toBe(dessinerCorolle(EXEMPLE_DE_COROLLE, taille));
    const s = sceneDeLaCorolle(EXEMPLE_DE_COROLLE, undefined, 820);
    expect(s.secteurs.map(x => x.cle)).toEqual(["contient:sortant:molécule", "issue_de:entrant:matière", "variete_de:entrant:plante", "porte_sur:entrant:énoncé", "terroirs"]);
    expect(s.vides?.loges.map(l => l.cle)).toEqual(["experiences", "descripteurs"]);
    expect(s.marques).toHaveLength(24);
    expect(s.noms.filter(x => x.genre === "nom")).toHaveLength(24);
    const pts = s.marques.map(p => ({ p, xy: pointDUnePlace(s.geometrie, p) }));
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++) expect(Math.hypot(pts[i].xy[0] - pts[j].xy[0], pts[i].xy[1] - pts[j].xy[1]) - pts[i].p.rayon - pts[j].p.rayon).toBeGreaterThanOrEqual(-1);
    expect(dessinerCorolle(EXEMPLE_DE_COROLLE, "vignette")).toContain("<svg");
    expect(exporterSvg(dessinerCorolle(EXEMPLE_DE_COROLLE, taille))).not.toContain("var(");
  });
});

describe("2. une marque par objet lu, les clés de la liste", () => {
  for (const cas of CAS)
    for (const largeur of LARGEURS)
      it(`${cas.nom}, ${largeur} px`, () => {
        const spec = cas.spec();
        const lecture = lireRelations(spec, etatInitial(spec));
        const attendues = lecture.groupes
          .filter(g => g.groupe.choisi && g.dessine && g.groupe.genre === "marques" && !g.masque && !CATEGORIES_D_ARTICLES.includes(g.groupe.cle))
          .flatMap(g => g.marques.filter(m => !m.masquee).map(m => m.marque.cle));
        const s = scene(spec, largeur);
        expect(s.marques.map(p => p.cle)).toEqual(attendues);
        expect(s.marques).toHaveLength(cas.marques);
        expect(s.secteurs).toHaveLength(cas.secteurs);
        expect(dessinees(dessinerCorolle(spec, { nom: "figure", largeur }))).toEqual(attendues);
        expect(new Set(attendues).size).toBe(attendues.length);
      });

  it("une marque masquée n'est pas dessinée, et le pied la compte ; un groupe masqué n'a plus de secteur", () => {
    const spec = casPetit();
    const cle = spec.groupes.find(g => g.cle === MOLECULES)!.marques[2].cle;
    const etat = appliquer(spec, etatInitial(spec), { action: "masquer", cible: { genre: "marque", cle } });
    const svg = dessinerCorolle(spec, "figure", etat);
    expect(dessinees(svg)).toHaveLength(59);
    expect(dessinees(svg)).not.toContain(cle);
    expect(svg).toContain("1 marque masquée, comptée.");
    const sansTerroirs = appliquer(spec, etatInitial(spec), { action: "masquer", cible: { genre: "groupe", cle: TERROIRS } });
    expect(scene(spec, 720, sansTerroirs).secteurs.map(s => s.cle)).not.toContain(TERROIRS);
  });

  it("les articles ne sont pas un secteur : ils sont sur la ligne des années, et le pied le dit", () => {
    const spec = casPetit();
    expect(scene(spec, 720).secteurs.map(s => s.cle)).not.toContain(ARTICLES);
    expect(dessinerCorolle(spec)).toContain("Articles qui en traitent : 3, sur la ligne des années");
  });

  it("une couche calculée allumée est un secteur comme un autre, et ses marques gardent le trait D", () => {
    const spec = casPetit();
    expect(scene(spec, 720).secteurs.map(s => s.cle)).not.toContain(RECETTES_NOMMANT);
    const etat = appliquer(spec, etatInitial(spec), { action: "reinclure", cible: { genre: "couche", cle: RECETTES_NOMMANT } });
    const s = scene(spec, 720, etat);
    expect(secteurDe(s, RECETTES_NOMMANT)).toMatchObject({ calculee: true, dessinees: 2 });
    for (const p of s.marques.filter(p => p.secteur === RECETTES_NOMMANT)) {
      expect(p.sigle).toBe("D");
      expect(p.style).toBe(styleDeLaMarque("D", teinteDe("objet"), p.rayon));
      expect(p.style).toContain("stroke-opacity:0.55");
    }
  });
});

describe("3. la distance est le nombre d'articles", () => {
  for (const cas of CAS)
    for (const largeur of LARGEURS)
      it(`${cas.nom}, ${largeur} px`, () => {
        const s = scene(cas.spec(), largeur);
        const g = s.geometrie;
        for (const p of s.marques) {
          const rangsDuSecteur = secteurDe(s, p.secteur).rangs;
          if (p.articles >= 2 && p.rang === 0) expect(Math.abs(p.distance - distanceDe(g, p.articles))).toBeLessThanOrEqual(0.01);
          else if (p.articles >= 2) expect(Math.abs(p.distance - distanceDe(g, p.articles))).toBeLessThanOrEqual(pasDeRang(p) + 0.01);
          else if (p.articles === 1) expect(Math.abs(p.distance - distanceDe(g, 1))).toBeLessThanOrEqual(((rangsDuSecteur - 1) / 2) * pasDeRang(p) + 0.01);
          else {
            expect(p.distance).toBeLessThanOrEqual(g.R + 0.01);
            expect(p.distance).toBeGreaterThanOrEqual(g.R - (rangsDuSecteur - 1) * pasDeRang(p) - 0.01);
          }
        }
        // Plus de témoins : jamais plus loin.
        const tries = [...s.marques].sort((a, b) => a.articles - b.articles);
        let plusLoin = Infinity;
        let precedent = -1;
        let minDuNombre = Infinity;
        for (const p of tries) {
          if (p.articles !== precedent) {
            plusLoin = Math.min(plusLoin, minDuNombre);
            minDuNombre = Infinity;
            precedent = p.articles;
          }
          expect(p.distance).toBeLessThanOrEqual(plusLoin + 0.01);
          minDuNombre = Math.min(minDuNombre, p.distance);
        }
      });

  it("les cercles : aucun, 1, 2, 4, 8, 16, 32 et +, chacun double le nombre ; les mêmes sur toutes les fiches", () => {
    expect(CERCLES.map(c => c.articles)).toEqual([0, 1, 2, 4, 8, 16, 32]);
    for (const largeur of LARGEURS) {
      const [a, b] = [scene(casPetit(), largeur), scene(casDense(), largeur)];
      expect(a.cercles).toEqual(b.cercles);
      const g = a.geometrie;
      expect(a.cercles.map(c => c.rayon)).toEqual([g.R, ...[1, 2, 3, 4, 5, 6].map(k => g.R - k * g.pas)]);
      expect(g.pas).toBeCloseTo((g.R - g.rIn) / 6, 10);
      expect(distanceDe(g, 59)).toBe(distanceDe(g, 32));
    }
  });

  it("dans le petit cas, aucun cercle n'est saturé : toute marque à deux articles ou plus est exactement sur son cercle", () => {
    for (const largeur of LARGEURS) for (const p of scene(casPetit(), largeur).marques) if (p.articles >= 2) expect(p.rang).toBe(0);
  });

  it("sans appui : au bord, plus petite, et elle reste", () => {
    const spec = casPetit();
    const etat = appliquer(spec, etatInitial(spec), { action: "exclure", cible: { genre: "sigle", sigle: "L" } });
    const [avant, apres] = [scene(spec, 720), scene(spec, 720, etat)];
    expect(apres.marques.map(p => p.cle)).toEqual(avant.marques.map(p => p.cle));
    const perdues = apres.marques.filter(p => !p.appui);
    expect(perdues.length).toBeGreaterThan(0);
    for (const p of perdues) {
      const a = place(avant, p.cle);
      expect(p.distance).toBeGreaterThan(apres.geometrie.R - apres.geometrie.pas / 2);
      expect(p.rayon).toBeLessThan(a.rayon);
      expect(p.trait).toBeNull();
    }
    expect(dessinerCorolle(spec, "figure", etat)).toContain('data-sans-appui="1"');
  });
});

describe("4. l'angle est la catégorie", () => {
  for (const cas of CAS)
    for (const largeur of LARGEURS)
      it(`${cas.nom}, ${largeur} px : chaque marque dans son secteur, les secteurs ne se recouvrent pas`, () => {
        const spec = cas.spec();
        const s = scene(spec, largeur);
        const ordre = spec.groupes.map(g => g.cle);
        expect(s.secteurs.map(x => x.cle)).toEqual(ordre.filter(c => s.secteurs.some(x => x.cle === c)));
        let fin = 0;
        for (const x of s.secteurs) {
          expect(x.a0).toBeGreaterThan(fin);
          expect(x.a1).toBeGreaterThan(x.a0);
          fin = x.a1;
        }
        if (s.vides) {
          expect(s.vides.a0).toBeGreaterThanOrEqual(fin);
          expect(s.vides.a1 - s.vides.a0).toBeLessThanOrEqual(deg(30) + 1e-9);
          fin = s.vides.a1;
        }
        // Un vide en haut porte le nom des cercles.
        expect(fin).toBeLessThan(TAU - deg(4));
        if (s.secteurs.length) expect(s.secteurs[0].a0).toBeGreaterThan(deg(4));
        for (const p of s.marques) {
          const x = secteurDe(s, p.secteur);
          expect(p.angle).toBeGreaterThan(x.a0);
          expect(p.angle).toBeLessThan(x.a1);
        }
      });

  it("exclure un témoin, un sigle ou reculer dans les années ne change l'angle d'aucune marque", () => {
    for (const spec of [casPetit(), casDense()])
      for (const largeur of LARGEURS) {
        const avant = parCle(scene(spec, largeur));
        const initial = etatInitial(spec);
        const lectures = [
          scene(spec, largeur, appliquer(spec, initial, { action: "exclure", cible: { genre: "temoin", id: spec.temoins.find(t => t.marques > 1)!.id } })),
          scene(spec, largeur, appliquer(spec, initial, { action: "exclure", cible: { genre: "sigle", sigle: "L" } })),
          scene(spec, largeur, appliquer(spec, initial, { action: "exclure", cible: { genre: "sigle", sigle: "B" } })),
          scene(spec, largeur, undefined, { jusque: 1975 }),
          scene(spec, largeur, undefined, { jusque: 1900 }),
        ];
        for (const s of lectures) {
          expect(s.marques).toHaveLength(avant.size);
          let bouge = 0;
          for (const p of s.marques) {
            expect(p.angle).toBe(avant.get(p.cle)!.angle);
            const a = avant.get(p.cle)!;
            if (p.distance !== a.distance || p.rayon !== a.rayon || p.appui !== a.appui) bouge++;
          }
          expect(bouge).toBeGreaterThan(0);
          expect(s.secteurs.map(x => [x.cle, x.a0, x.a1])).toEqual(scene(spec, largeur).secteurs.map(x => [x.cle, x.a0, x.a1]));
        }
      }
  });

  it("une catégorie de quatorze marques au plus garde l'ordre de la spécification, et reçoit jusqu'à 3,5° par marque", () => {
    const spec = casPetit();
    const s = scene(spec, 720);
    // Quand la place manque aux grandes catégories, une petite garde 3,5° par marque ; jamais moins qu'une grande.
    const dense = scene(casDense(), 720);
    for (const x of dense.secteurs.filter(x => x.petit)) expect(x.pas).toBeCloseTo(deg(3.5), 10);
    for (const x of dense.secteurs.filter(x => !x.petit)) expect(x.pas).toBeLessThan(deg(1));
    for (const x of s.secteurs.filter(x => x.petit)) {
      expect(x.pas).toBeGreaterThanOrEqual(secteurDe(s, MOLECULES).pas - 1e-9);
      const angles = s.marques.filter(p => p.secteur === x.cle).map(p => p.angle);
      expect(angles).toEqual([...angles].sort((a, b) => a - b));
      expect(s.marques.filter(p => p.secteur === x.cle).map(p => p.cle)).toEqual(spec.groupes.find(g => g.cle === x.cle)!.marques.map(m => m.cle));
    }
    expect(secteurDe(s, MOLECULES).petit).toBe(false);
  });

  it("la largeur d'un secteur suit son nombre de marques", () => {
    const s = scene(casDense(), 960);
    const [grand, moyen] = [secteurDe(s, MOLECULES), secteurDe(s, MARQUEURS)];
    expect((grand.a1 - grand.a0) / (moyen.a1 - moyen.a0)).toBeCloseTo(400 / 40, 5);
  });

  it("chaque classe de témoins se répartit sur tout le secteur", () => {
    const s = scene(casDense(), 960);
    const x = secteurDe(s, MOLECULES);
    const tiers = (p: PlaceDeMarque) => Math.min(2, Math.floor(((p.angle - x.a0) / (x.a1 - x.a0)) * 3));
    for (const [min, max] of [[1, 1], [2, 3], [4, 7], [8, 15], [16, 99]]) {
      const classe = s.marques.filter(p => p.secteur === MOLECULES && p.articlesDeLaSpec >= min && p.articlesDeLaSpec <= max);
      expect(classe.length).toBeGreaterThan(3);
      expect(new Set(classe.map(tiers)).size).toBe(3);
    }
  });

  it("un secteur ouvert prend 84 % de l'angle des secteurs ; les autres gardent leur ordre", () => {
    const spec = casPetit();
    const [ferme, ouvert] = [scene(spec, 960), scene(spec, 960, undefined, { ouvert: MOLECULES })];
    const somme = (s: SceneDeLaCorolle) => s.secteurs.reduce((t, x) => t + (x.a1 - x.a0), 0);
    const x = secteurDe(ouvert, MOLECULES);
    expect(x.ouvert).toBe(true);
    expect((x.a1 - x.a0) / somme(ouvert)).toBeCloseTo(0.84, 6);
    expect(somme(ouvert)).toBeCloseTo(somme(ferme), 6);
    expect(ouvert.secteurs.map(s => s.cle)).toEqual(ferme.secteurs.map(s => s.cle));
    expect(ouvert.ouvert).toBe(MOLECULES);
    // Une clé qui n'est pas un secteur n'ouvre rien.
    expect(scene(spec, 960, undefined, { ouvert: "inconnue" })).toEqual({ ...ferme });
  });

  it("les catégories vides sont réunies à la fin : une loge chacune, 30° en tout au plus", () => {
    const spec = casVide();
    const s = scene(spec, 720);
    const vides = spec.groupes.filter(g => g.genre === "marques" && !g.calculee && !CATEGORIES_D_ARTICLES.includes(g.cle));
    expect(s.secteurs).toEqual([]);
    expect(s.vides!.loges.map(l => l.cle)).toEqual(vides.map(g => g.cle));
    expect(s.vides!.a1 - s.vides!.a0).toBeLessThanOrEqual(deg(30) + 1e-9);
    const svg = dessinerCorolle(spec);
    expect(svg.match(/data-loge-vide=/g)).toHaveLength(vides.length);
    expect(svg).toContain(`data-loges-vides="${vides.length}"`);
    expect(svg).toContain("Aucune marque à dessiner dans cette lecture.");
    expect(svg).toContain("Loges vides, en pointillé :");
    expect(dessinees(svg)).toEqual([]);
  });
});

describe("5. aucune marque n'en recouvre une autre", () => {
  for (const cas of [...CAS, { nom: "dense, 400 chargées sur 919", spec: () => casDense(919) }, { nom: "molécule", spec: casMolecule }])
    for (const largeur of LARGEURS)
      it(`${cas.nom}, ${largeur} px : jamais de plus d'un pixel, lecture entière`, () => {
        for (const options of [{}, { ouvert: MOLECULES }]) {
          const s = scene(cas.spec(), largeur, undefined, options);
          const pts = s.marques.map(p => ({ p, xy: pointDUnePlace(s.geometrie, p) }));
          let pire = Infinity;
          for (let i = 0; i < pts.length; i++)
            for (let j = i + 1; j < pts.length; j++) {
              const d = Math.hypot(pts[i].xy[0] - pts[j].xy[0], pts[i].xy[1] - pts[j].xy[1]) - pts[i].p.rayon - pts[j].p.rayon;
              if (d < pire) pire = d;
            }
          expect(pire).toBeGreaterThanOrEqual(-1);
          // Aucune marque ne touche le cœur, ni ne sort du disque.
          for (const p of s.marques) {
            expect(p.distance - p.rayon).toBeGreaterThan(s.geometrie.r0 + 2);
            expect(p.distance + p.rayon).toBeLessThanOrEqual(s.geometrie.R + 5);
          }
        }
      });

  it("un cercle saturé prend des rangs : aucune marque n'en recouvre une autre, et le pied le dit", () => {
    for (const largeur of LARGEURS) {
      const s = scene(casSature(150), largeur);
      const g = s.geometrie;
      const surLeCercle = s.marques.filter(p => p.articles === 4);
      expect(surLeCercle).toHaveLength(150);
      expect(new Set(surLeCercle.map(p => p.rang)).size).toBeGreaterThan(1);
      for (const p of surLeCercle) expect(Math.abs(p.distance - distanceDe(g, 4))).toBeLessThanOrEqual(p.rang === 0 ? 0.01 : pasDeRang(p) + 0.01);
      const pts = s.marques.map(p => ({ p, xy: pointDUnePlace(g, p) }));
      for (let i = 0; i < pts.length; i++)
        for (let j = i + 1; j < pts.length; j++) expect(Math.hypot(pts[i].xy[0] - pts[j].xy[0], pts[i].xy[1] - pts[j].xy[1]) - pts[i].p.rayon - pts[j].p.rayon).toBeGreaterThanOrEqual(-1);
      expect(s.rangs).toBeGreaterThan(1);
      expect(lisible(dessinerCorolle(casSature(150), { nom: "figure", largeur }))).toContain(NOTE_DES_RANGS);
    }
  });

  it("quand la place manque, les rangs : deux ou trois, jamais plus, et le pied le dit", () => {
    const dense = scene(casDense(), 320);
    expect(dense.rangs).toBeGreaterThan(1);
    expect(dense.rangs).toBeLessThanOrEqual(3);
    expect(lisible(dessinerCorolle(casDense(), { nom: "figure", largeur: 320 }))).toContain(NOTE_DES_RANGS);
    expect(NOTE_DES_RANGS).toBe("Quand la place manque, les marques d'un même cercle se serrent sur deux ou trois rangs : le rang ne veut rien dire.");
    const petit = scene(casUneMarque(), 720);
    expect(petit.rangs).toBe(1);
    expect(lisible(dessinerCorolle(casUneMarque()))).not.toContain("le rang ne veut rien dire");
  });
});

describe("6. aucun trait ne passe sous une marque d'une autre catégorie", () => {
  for (const cas of [...CAS, { nom: "molécule", spec: casMolecule }])
    for (const largeur of LARGEURS)
      it(`la corolle — ${cas.nom}, ${largeur} px : un trait reste dans son secteur`, () => {
        const s = scene(cas.spec(), largeur);
        const g = s.geometrie;
        const pts = s.marques.map(p => ({ p, xy: pointDUnePlace(g, p) }));
        for (const { p } of pts) {
          if (!p.trait) continue;
          const x = secteurDe(s, p.secteur);
          expect(p.angle).toBeGreaterThan(x.a0);
          expect(p.angle).toBeLessThan(x.a1);
          const [x1, y1] = pointDUnePlace(g, { angle: p.angle, distance: g.r0 + 1 });
          const [x2, y2] = pointDUnePlace(g, { angle: p.angle, distance: p.distance - p.rayon });
          for (const q of pts) if (q.p.secteur !== p.secteur) expect(distanceAuSegment(q.xy[0], q.xy[1], x1, y1, x2, y2)).toBeGreaterThan(q.p.rayon);
        }
      });

  it("un trait part du bord du cœur et s'arrête au bord de la marque ; seulement pour un témoin actif, un sigle V ou une transformation", () => {
    const spec = casPetit();
    const s = scene(spec, 720);
    for (const p of s.marques) expect(p.trait !== null).toBe(p.appui && (p.articles > 0 || p.sigle === "V"));
    expect(s.marques.filter(p => p.trait && p.articles === 0).length).toBeGreaterThan(0);
    const svg = dessinerCorolle(spec);
    expect(svg.match(/data-trait=/g)).toHaveLength(s.marques.filter(p => p.trait).length);
    const m = casMolecule();
    const sm = scene(m, 720);
    for (const p of sm.marques.filter(p => p.secteur === DEVIENT)) expect(p.trait).toMatchObject({ pointe: "vers la marque" });
    for (const p of sm.marques.filter(p => p.secteur === VIENT_DE)) expect(p.trait).toMatchObject({ pointe: "vers le centre" });
    const svgm = dessinerCorolle(m);
    expect(svgm.match(/data-sens="vers la marque"/g)).toHaveLength(2);
    expect(svgm.match(/data-sens="vers le centre"/g)).toHaveLength(1);
  });

  it(`au-delà de ${TRAITS_SANS_PALIR} traits d'un même style, leur opacité baisse : × 70/k, 0,3 au moins`, () => {
    const dense = scene(casDense(), 960);
    const parStyle = new Map<string, PlaceDeMarque[]>();
    for (const p of dense.marques) if (p.trait) parStyle.set(p.trait.style, [...(parStyle.get(p.trait.style) ?? []), p]);
    const [plein] = [...parStyle.values()].sort((a, b) => b.length - a.length);
    expect(plein.length).toBeGreaterThan(TRAITS_SANS_PALIR);
    const pleine = scene(casUneMarque(), 960).marques[0].trait!.opacite;
    for (const p of plein) expect(p.trait!.opacite).toBeCloseTo(Math.max(0.3, (pleine * TRAITS_SANS_PALIR) / plein.length), 10);
    for (const p of scene(casPetit(), 960).marques) if (p.trait) expect(p.trait.opacite).toBe(pleine);
  });

  for (const largeur of [320, 720])
    it(`les anneaux corrigés, ${largeur} px : un trait part du bord intérieur de son anneau`, () => {
      const svg = dessinerGraphe(casPetit(), { nom: "figure", largeur });
      const marques = [...svg.matchAll(/<g data-marque="([^"]+)"[^>]*>(.*?)<\/g>/g)].map(m => {
        const trait = /<line x1="([\d.-]+)" y1="([\d.-]+)" x2="([\d.-]+)" y2="([\d.-]+)" class="trait"/.exec(m[2])!;
        const corps = /<circle cx="([\d.-]+)" cy="([\d.-]+)" r="([\d.-]+)" class="marque"/.exec(m[2])!;
        return { groupe: m[1].split("|")[0], trait: trait.slice(1, 5).map(Number), corps: corps.slice(1, 4).map(Number) };
      });
      expect(marques.length).toBeGreaterThan(40);
      let sous = 0;
      for (const a of marques) for (const b of marques) if (a.groupe !== b.groupe && distanceAuSegment(b.corps[0], b.corps[1], a.trait[0], a.trait[1], a.trait[2], a.trait[3]) < b.corps[2]) sous++;
      expect(sous).toBe(0);
    });
});

describe("7. les noms de marge", () => {
  for (const cas of [...CAS, { nom: "dense, 400 chargées sur 919", spec: () => casDense(919) }])
    for (const largeur of LARGEURS)
      for (const options of [{}, { ouvert: MOLECULES }])
        it(`${cas.nom}, ${largeur} px${"ouvert" in options ? ", secteur ouvert" : ""} : 15 px au moins entre deux noms d'une colonne, tous dans le cadre`, () => {
          const s = scene(cas.spec(), largeur, undefined, options);
          const g = s.geometrie;
          if (largeur < 600) {
            expect(s.noms).toEqual([]);
            expect(dessinerCorolle(cas.spec(), { nom: "figure", largeur })).not.toContain("nom-de-marge");
            return;
          }
          for (const ancre of ["start", "end"] as const) {
            const ys = s.noms.filter(x => x.ancre === ancre).map(x => x.y);
            expect(ys).toEqual([...ys].sort((a, b) => a - b));
            for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(15);
          }
          for (const x of s.noms) {
            const w = largeurDuTexte(x.texte, TEXTE.marge);
            expect(x.y).toBeGreaterThanOrEqual(6);
            expect(x.y).toBeLessThanOrEqual(g.hauteur - 6);
            if (x.ancre === "start") expect(x.x + w).toBeLessThanOrEqual(g.largeur);
            else expect(x.x - w).toBeGreaterThanOrEqual(0);
            // Un nom ne mord pas sur le disque.
            expect(Math.abs(x.x - g.cx)).toBeGreaterThan(g.R + 20);
          }
        });

  it("le pas des noms, et leur taille", () => {
    expect(PAS_DES_NOMS).toBe(15.5);
    expect(TEXTE.marge).toBe(11.5);
    expect(dessinerCorolle(casPetit())).toContain("font-size:11.5px");
  });

  it("le titre de chaque catégorie, avec son total, avant ses noms ; une petite catégorie montre tous ses noms", () => {
    const s = scene(casPetit(), 960);
    const titres = s.noms.filter(x => x.genre === "tete");
    expect(titres.map(x => x.cle).sort()).toEqual([...s.secteurs.map(x => x.cle), "vides"].sort());
    expect(titres.find(x => x.cle === MOLECULES)!.texte).toBe("Molécules · 30");
    expect(titres.find(x => x.cle === TERROIRS)!.texte).toBe("Terroirs · 8");
    for (const x of s.secteurs.filter(x => x.petit)) {
      const noms = s.noms.filter(n => n.genre === "nom" && place(s, n.cle)?.secteur === x.cle);
      expect(noms).toHaveLength(x.dessinees);
      const titre = titres.find(t => t.cle === x.cle)!;
      for (const n of noms) {
        expect(n.ancre).toBe(titre.ancre);
        expect(n.y).toBeGreaterThan(titre.y);
      }
    }
  });

  it(`une grande catégorie : les plus attestées d'abord, ${NOMS_D_UN_SECTEUR} noms ; ${NOMS_D_UN_SECTEUR_OUVERT} si le secteur est ouvert`, () => {
    const spec = casDense();
    const nommees = (s: SceneDeLaCorolle) => s.noms.filter(x => x.genre === "nom" && place(s, x.cle).secteur === MOLECULES).map(x => place(s, x.cle));
    const ferme = nommees(scene(spec, 960));
    expect(ferme.length).toBeGreaterThan(10);
    expect(ferme.length).toBeLessThanOrEqual(NOMS_D_UN_SECTEUR);
    const ouvert = nommees(scene(spec, 960, undefined, { ouvert: MOLECULES }));
    expect(ouvert.length).toBeGreaterThan(ferme.length);
    expect(ouvert.length).toBeLessThanOrEqual(NOMS_D_UN_SECTEUR_OUVERT);
    const toutes = scene(spec, 960).marques.filter(p => p.secteur === MOLECULES);
    const seuil = Math.min(...ferme.map(p => p.articlesDeLaSpec));
    // Aucune marque plus attestée que la moins attestée des nommées n'est oubliée, sauf un nom systématique.
    for (const p of toutes) if (p.articlesDeLaSpec > seuil && !ferme.includes(p)) expect(/^\d/.test(p.nom) || ferme.length === NOMS_D_UN_SECTEUR).toBe(true);
    // Un nom systématique ne s'écrit qu'à trois témoins ou plus.
    for (const p of [...ferme, ...ouvert]) if (/^\d/.test(p.nom)) expect(p.articlesDeLaSpec).toBeGreaterThanOrEqual(3);
  });

  it("un nom qui commence par celui du centre perd ce début ; d'un énoncé, l'objet", () => {
    const s = scene(casPetit(), 960);
    const textes = s.noms.map(x => x.texte);
    expect(textes).toContain("… var. inventée");
    expect(textes).toContain("objet inventé 1");
    expect(textes.some(t => t.startsWith("Herbe d'essai —"))).toBe(false);
  });

  it("sous 600 px : un numéro au bord de chaque secteur, que le pied reprend", () => {
    const svg = dessinerCorolle(casPetit(), { nom: "figure", largeur: 320 });
    expect(svg.match(/class="numero-de-secteur"/g)).toHaveLength(7);
    expect(svg).toContain("1 · Molécules qu&#39;elle contient");
    expect(dessinerCorolle(casPetit(), { nom: "figure", largeur: 720 })).not.toContain("numero-de-secteur");
  });
});

describe("R5, R8 à R11 : la marque, ce qui n'est pas dessiné, le cœur, le pied, les tailles", () => {
  it("pleine pour V et L, creuse pour B, H et N, creuse et atténuée pour P et D ; un losange pour un énoncé", () => {
    expect(Object.fromEntries(Object.entries(CONTOURS).map(([s, c]) => [s, `${c.plein ? "pleine" : "creuse"}, ${c.contour}${c.attenue ? ", atténué" : ""}`]))).toEqual({
      V: "pleine, plein",
      L: "pleine, plein",
      B: "creuse, plein",
      N: "creuse, plein",
      H: "creuse, tirets",
      P: "creuse, pointillé, atténué",
      D: "creuse, pointillé, atténué",
    });
    const s = scene(casPetit(), 720);
    for (const p of s.marques.filter(p => p.appui)) {
      const plein = !p.style.includes("fill:var(--background)");
      expect(plein).toBe(p.sigle === "V" || p.sigle === "L");
      expect(p.forme).toBe(p.type === "énoncé" ? "losange" : "disque");
    }
    expect(new Set(s.marques.map(p => p.sigle))).toEqual(new Set(["V", "L", "B", "H", "N", "P"]));
    const svg = dessinerCorolle(casPetit());
    expect(svg.match(/<path d="[^"]+" class="marque"/g)).toHaveLength(5);
    // Un énoncé sans échelle prend la couleur d'action.
    for (const p of s.marques.filter(p => p.secteur === ENONCES)) expect(p.style).toContain("var(--primary)");
  });

  it("total plus grand que les marques chargées : un segment hachuré au bord, et la ligne du pied", () => {
    const spec = casDense(919);
    const s = scene(spec, 960);
    const x = secteurDe(s, MOLECULES);
    expect(x).toMatchObject({ total: 919, dessinees: 400, autres: 519 });
    expect(x.debutDesAutres).toBeGreaterThan(Math.max(...s.marques.filter(p => p.secteur === MOLECULES && p.articles < 2).map(p => p.angle)));
    expect(x.debutDesAutres).toBeLessThan(x.a1);
    const svg = dessinerCorolle(spec, { nom: "figure", largeur: 960 });
    expect(svg).toContain(`<g data-autres="${MOLECULES}">`);
    expect(svg).toContain("-hachures)");
    expect(lisible(svg)).toContain("Molécules : 400 dessinées sur 919. Les 519 autres, les moins attestées, sont comptées au bord.");
    expect(dessinerCorolle(casDense(), { nom: "figure", largeur: 960 })).not.toContain("<g data-autres");
  });

  it("le cœur : le nom du centre, trois lignes au plus, de 12 à 8,5 px", () => {
    const long = { ...casUneMarque(), centre: { ...casUneMarque().centre, nom: "Un nom de plante d'essai particulièrement long, avec son auteur et sa variété" } };
    for (const [spec, largeur] of [[casPetit(), 720], [long, 320], [long, 960]] as const) {
      const svg = dessinerCorolle(spec, { nom: "figure", largeur });
      const coeur = /<g data-centre="plante:7">(.*?)<\/g>/.exec(svg)![1];
      const lignes = [...coeur.matchAll(/<text [^>]*font-size:([\d.]+)px[^>]*font-weight:600[^>]*>([^<]*)<\/text>/g)];
      expect(lignes.length).toBeGreaterThanOrEqual(1);
      expect(lignes.length).toBeLessThanOrEqual(3);
      for (const l of lignes) {
        expect(Number(l[1])).toBeGreaterThanOrEqual(8.5);
        expect(Number(l[1])).toBeLessThanOrEqual(12);
      }
    }
    expect(dessinerCorolle(casPetit())).toContain(">espèce</text>");
  });

  it("le pied : la règle, les comptes, les catégories vides, la légende des sigles", () => {
    expect(REGLE_DE_LA_COROLLE).toBe(
      "L'angle est la catégorie. Plus un objet est près du centre, plus d'articles le relient à la fiche : chaque cercle double leur nombre. Ce n'est ni une teneur, ni une solidité : une molécule très étudiée a plus d'articles."
    );
    for (const largeur of LARGEURS) {
      const t = lisible(dessinerCorolle(casPetit(), { nom: "figure", largeur }));
      expect(t).toContain("L'angle est la catégorie.");
      expect(t).toContain("une molécule très étudiée a plus d'articles.");
      expect(t).toContain("Molécules qu'elle contient : 30 marques");
      expect(t).toContain("Loges vides, en pointillé :");
      expect(t).toContain("couche calculée, éteinte.");
      for (const sigle of ["V validé", "L lu", "B présent", "H hérité", "N écrit", "P proposé"]) expect(t).toContain(sigle);
    }
  });

  it("la légende des sigles passe à la ligne sur un écran étroit : dans la corolle, et dans les anneaux", () => {
    const xs = (svg: string) => [...svg.matchAll(/<text x="([\d.]+)"[^>]*>([^<]*)<\/text>/g)].map(m => Number(m[1]) + largeurDuTexte(m[2], TEXTE.annexe));
    const corolle = /<g class="pied">(.*)<\/g><\/svg>/.exec(dessinerCorolle(casPetit(), { nom: "figure", largeur: 320 }))![1];
    for (const x of xs(corolle)) expect(x).toBeLessThanOrEqual(330);
    const spec = casPetit();
    const marques = lireRelations(spec, etatInitial(spec)).groupes.filter(g => g.dessine).flatMap(g => g.marques);
    const legende = legendeDesSigles(marques, 12, 0, 320);
    expect(xs(legende.contenu).length).toBe(6);
    for (const x of xs(legende.contenu)) expect(x).toBeLessThanOrEqual(320);
    expect(legende.y).toBeGreaterThan(18 + 14);
  });

  it("la vignette : les secteurs en parts teintées, sans marque ni texte", () => {
    const svg = dessinerCorolle(casPetit(), "vignette");
    expect(svg).toContain('width="36"');
    expect(svg.match(/data-secteur=/g)).toHaveLength(7);
    expect(svg).not.toContain("data-marque");
    expect(svg).not.toContain("<text");
    expect(dessinerCorolle(casVide(), "vignette")).toContain("data-absences=");
  });

  it("la planche : la corolle à 760 px avec ses noms, puis titre, date, comptes, empreinte, frise et annexe", () => {
    const spec = casPetit();
    const svg = dessinerCorolle(spec, "planche");
    expect(svg).toContain('width="760"');
    expect(dessinees(svg)).toHaveLength(60);
    expect(svg).toContain("nom-de-marge");
    expect(svg).toContain("Herbe d&#39;essai");
    expect(svg).toContain("31.12.2026");
    expect(svg).toContain(empreinteAfficheeDe(spec, etatInitial(spec)));
    expect(svg).toContain('class="temoin');
    expect(exporterSvg(svg)).not.toContain("var(");
    expect(exporterSvg(dessinerCorolle(spec))).not.toContain("var(");
  });
});

describe("la règle de disposition, et les anneaux qui restent", () => {
  it("la corolle pour une plante ou une molécule sans second saut ; les anneaux sinon", () => {
    const plante = casPetit();
    expect(corolleConvient(plante)).toBe(true);
    expect(corolleConvient(casMolecule())).toBe(true);
    for (const type of ["article", "énoncé", "lieu-période"] as const) expect(corolleConvient({ centre: { ...plante.centre, type }, second: undefined })).toBe(false);
    const second = { ...plante, second: { objets: [{}] } } as unknown as SpecRelations;
    expect(corolleConvient(second)).toBe(false);
    expect(dessinerLeGraphe(plante)).toBe(dessinerCorolle(plante));
    const article = { ...plante, centre: { ...plante.centre, type: "article" as const } };
    expect(dessinerLeGraphe(article)).toBe(dessinerGraphe(article));
    expect(dessinerLeGraphe(article)).not.toContain("corolle");
  });

  it("regles.disposition suit le dessin", () => {
    expect(regleDeDisposition("plante", false)).toBe(REGLE_DE_LA_COROLLE);
    expect(regleDeDisposition("molécule", false)).toBe(REGLE_DE_LA_COROLLE);
    for (const type of ["article", "énoncé", "lieu-période"] as const) expect(regleDeDisposition(type, false)).toBe(`${REGLE_DU_GRAPHE} ${REGLE_DES_ANNEAUX}`);
    expect(regleDeDisposition("plante", true)).toBe(`${REGLE_DU_GRAPHE} ${REGLE_DES_ANNEAUX}`);
  });
});

describe("8. interpolerLesScenes", () => {
  const spec = casPetit();
  const a = scene(spec, 720);
  const b = scene(spec, 720, appliquer(spec, etatInitial(spec), { action: "exclure", cible: { genre: "sigle", sigle: "L" } }));
  const ouvert = scene(spec, 720, undefined, { ouvert: TERROIRS });

  it("t = 0 rend a, t = 1 rend b", () => {
    const debut = interpolerLesScenes(a, b, 0);
    const fin = interpolerLesScenes(a, b, 1);
    for (const p of a.marques) expect(debut.marques.find(m => m.cle === p.cle)).toMatchObject({ angle: p.angle, distance: p.distance, rayon: p.rayon, opacite: p.opacite, presence: "reste" });
    for (const p of b.marques) expect(fin.marques.find(m => m.cle === p.cle)).toEqual({ cle: p.cle, angle: p.angle, distance: p.distance, rayon: p.rayon, opacite: p.opacite, presence: "reste" });
    expect(fin).toEqual(imageDUneScene(b));
    expect(interpolerLesScenes(a, a, 0.5)).toEqual(imageDUneScene(a));
  });

  it("une marque qui reste va de sa place à la nouvelle en angle et en distance, lent, rapide, lent", () => {
    const cle = a.marques.find(p => place(ouvert, p.cle).angle !== p.angle && place(b, p.cle).distance !== p.distance)!.cle;
    const [pa, po] = [place(a, cle), place(ouvert, cle)];
    const m = interpolerLesScenes(a, ouvert, 0.5).marques.find(x => x.cle === cle)!;
    expect(m.angle).toBeCloseTo(pa.angle + plusCourt(pa.angle, po.angle) / 2, 10);
    expect(m.distance).toBeCloseTo((pa.distance + po.distance) / 2, 10);
    // En distance seulement quand l'angle ne change pas : la marque glisse le long de son rayon.
    const [qa, qb] = [place(a, cle), place(b, cle)];
    const q = interpolerLesScenes(a, b, 0.25).marques.find(x => x.cle === cle)!;
    expect(q.angle).toBe(qa.angle);
    expect(q.distance).toBeCloseTo(qa.distance + (qb.distance - qa.distance) * doux(0.25), 10);
    expect(doux(0)).toBe(0);
    expect(doux(1)).toBe(1);
    expect(doux(0.5)).toBe(0.5);
    expect(doux(0.1)).toBeLessThan(0.1);
    expect(doux(0.9)).toBeGreaterThan(0.9);
  });

  it("l'angle par le plus court", () => {
    expect(plusCourt(0.1, TAU - 0.1)).toBeCloseTo(-0.2, 10);
    expect(plusCourt(TAU - 0.1, 0.1)).toBeCloseTo(0.2, 10);
    expect(plusCourt(1, 2)).toBeCloseTo(1, 10);
    expect(Math.abs(plusCourt(0, Math.PI - 1e-9))).toBeLessThanOrEqual(Math.PI);
    const depart = { marques: [{ cle: a.marques[0].cle, angle: a.marques[0].angle + TAU - 0.3, distance: 50, rayon: 3, opacite: 1, presence: "reste" as const }], decor: { ancien: 0, nouveau: 0 }, empreinte: "" };
    const m = interpolerLesScenes(depart, a, 0.5).marques.find(x => x.cle === a.marques[0].cle)!;
    expect(m.angle).toBeCloseTo(a.marques[0].angle + TAU - 0.15, 10);
    expect(interpolerLesScenes(depart, a, 1).marques.find(x => x.cle === a.marques[0].cle)!.angle).toBe(a.marques[0].angle);
  });

  it("ce qui entre paraît à sa place sur les derniers 40 % ; ce qui sort s'efface sur les premiers 30 %", () => {
    const cle = spec.groupes.find(g => g.cle === MOLECULES)!.marques[0].cle;
    const sans = scene(spec, 720, appliquer(spec, etatInitial(spec), { action: "masquer", cible: { genre: "marque", cle } }));
    const entre = (t: number) => interpolerLesScenes(sans, a, t).marques.find(m => m.cle === cle)!;
    const sort = (t: number) => interpolerLesScenes(a, sans, t).marques.find(m => m.cle === cle)!;
    const p = place(a, cle);
    for (const t of [0, 0.3, 0.6]) expect(entre(t)).toMatchObject({ presence: "entre", opacite: 0, angle: p.angle, distance: p.distance });
    expect(entre(0.8).opacite).toBeCloseTo(0.5, 10);
    expect(entre(1).opacite).toBe(1);
    expect(sort(0)).toMatchObject({ presence: "sort", opacite: 1, angle: p.angle, distance: p.distance });
    expect(sort(0.15).opacite).toBeCloseTo(0.5, 10);
    for (const t of [0.3, 0.6, 0.99]) expect(sort(t).opacite).toBe(0);
    expect(sort(1)).toBeUndefined();
  });

  it("les secteurs et les noms s'effacent puis reviennent ; un décor égal ne s'efface pas", () => {
    expect(a.decor).toBe(b.decor);
    expect(interpolerLesScenes(a, b, 0.5).decor).toEqual({ ancien: 0, nouveau: 1 });
    expect(a.decor).not.toBe(ouvert.decor);
    expect(interpolerLesScenes(a, ouvert, 0).decor).toEqual({ ancien: 1, nouveau: 0 });
    expect(interpolerLesScenes(a, ouvert, 0.5).decor).toEqual({ ancien: 0, nouveau: 0 });
    expect(interpolerLesScenes(a, ouvert, 1).decor).toEqual({ ancien: 0, nouveau: 1 });
  });

  it("un changement pendant un mouvement repart des places en cours", () => {
    const enCours = interpolerLesScenes(a, ouvert, 0.4);
    const reparti = interpolerLesScenes(enCours, b, 0);
    for (const m of reparti.marques.filter(m => m.presence === "reste")) expect(m).toMatchObject(enCours.marques.find(x => x.cle === m.cle)!);
    expect(interpolerLesScenes(enCours, b, 1)).toEqual(imageDUneScene(b));
  });
});

describe("9. lectureJusquEn, et la ligne des années", () => {
  const spec = casPetit();
  const etat = appliquer(spec, etatInitial(spec), { action: "exclure", cible: { genre: "sigle", sigle: "H" } });
  const actifs = (annee: number | null) => lectureJusquEn(spec, etat, annee).temoins.filter(t => t.actif).length;
  const etendue = etendueDesAnnees(spec)!;

  it("l'étendue : de la première à la dernière année, et les articles sans date", () => {
    expect(etendue.debut).toBeGreaterThanOrEqual(1950);
    expect(etendue.fin).toBeLessThanOrEqual(2019);
    expect(etendue.sansDate).toBeGreaterThan(0);
    expect(etendueDesAnnees(casVide())).toBeNull();
  });

  it("toutes les années : la lecture entière ; à la dernière année, il ne manque que les articles sans date", () => {
    expect(lectureJusquEn(spec, etat, null)).toEqual(lireRelations(spec, etat));
    const sansDate = lireRelations(spec, etat).temoins.filter(t => t.actif && t.temoin.annee === null).length;
    expect(actifs(etendue.fin)).toBe(actifs(null) - sansDate);
    const date = { ...spec, temoins: spec.temoins.filter(t => t.annee !== null), lignes: spec.lignes.filter(l => l.temoin === null || spec.temoins.find(t => t.id === l.temoin)!.annee !== null) };
    expect(lectureJusquEn(date, etatInitial(date), etendue.fin)).toEqual(lireRelations(date, etatInitial(date)));
  });

  it("avant la première année, aucun témoin actif ; les témoins actifs ne décroissent jamais", () => {
    expect(actifs(etendue.debut - 1)).toBe(0);
    let avant = 0;
    for (let annee = etendue.debut - 1; annee <= etendue.fin; annee++) {
      const k = actifs(annee);
      expect(k).toBeGreaterThanOrEqual(avant);
      avant = k;
    }
    expect(actifs(null)).toBeGreaterThanOrEqual(avant);
    expect(avant).toBeGreaterThan(10);
  });

  it("l'historique et l'empreinte sont intacts : l'état n'est pas touché", () => {
    const copie = JSON.stringify(etat);
    const empreinte = empreinteAfficheeDe(spec, etat);
    lectureJusquEn(spec, etat, 1970);
    sceneDeLaCorolle(spec, etat, 720, { jusque: 1970 });
    dessinerCorolle(spec, "figure", etat, { jusque: 1970 });
    expect(JSON.stringify(etat)).toBe(copie);
    expect(empreinteAfficheeDe(spec, etat)).toBe(empreinte);
    expect(etat.historique).toHaveLength(1);
  });

  it("une marque sans autre ligne devient « sans appui » et reste au bord ; elle rentre quand son premier article paraît", () => {
    const s0 = scene(spec, 720, undefined, { jusque: etendue.debut - 1 });
    expect(s0.marques).toHaveLength(60);
    expect(s0.marques.every(p => p.articles === 0)).toBe(true);
    const entiere = scene(spec, 720);
    let rentrees = 0;
    for (const p of entiere.marques.filter(p => p.articles > 0)) {
      const avant = place(s0, p.cle);
      expect(avant.appui).toBe(false);
      expect(avant.distance).toBeGreaterThan(p.distance);
      rentrees++;
    }
    expect(rentrees).toBe(24);
    expect(dessinerCorolle(spec, "figure", undefined, { jusque: 1975 })).toContain("Lecture arrêtée à 1975");
    expect(dessinerCorolle(spec)).not.toContain("Lecture arrêtée");
  });

  it("la phrase qui suit le curseur", () => {
    const initial = etatInitial(spec);
    const rapportes = scene(spec, 720).marques.filter(p => p.articles > 0).length;
    const lue = lectureJusquEn(spec, initial, 1975);
    const k = lue.temoins.filter(t => t.actif).length;
    const objets = scene(spec, 720, undefined, { jusque: 1975 }).marques.filter(p => p.articles > 0).length;
    const sansDate = spec.temoins.filter(t => t.annee === null).length;
    expect(phraseDesAnnees(spec, initial, 1975)).toBe(
      `Jusqu'en 1975 : ${k} articles, ${objets} objets rapportés sur ${rapportes}. Les liens sans article n'ont pas de date : ils restent au bord. ${sansDate} articles sans date ne comptent qu'à la fin.`
    );
    expect(phraseDesAnnees(spec, initial, null)).toContain("Toutes les années :");
    expect(pasDeRejeu(1950, 2019, true)).toBe(1);
    expect(pasDeRejeu(1800, 2020, true)).toBe(3);
    expect(pasDeRejeu(1950, 2019, false)).toBe(10);
  });

  it("la frise : l'option « jusque » pâlit les articles d'après et trace le curseur ; sans elle, rien ne change", () => {
    const sans = dessinerFrise(spec, 720);
    expect(sans).not.toContain("curseur-des-annees");
    expect(dessinerFrise(spec, 720, undefined, {})).toBe(sans);
    expect(dessinerFrise(spec, 720, undefined, { jusque: null })).toBe(sans);
    const avec = dessinerFrise(spec, 720, undefined, { jusque: 1975 });
    expect(avec).toContain('data-jusque="1975"');
    const points = [...avec.matchAll(/<circle [^>]*data-annee="(\d+)"[^>]*>/g)];
    expect(points.length).toBeGreaterThan(20);
    for (const p of points) expect(p[0].includes('opacity="0.22"')).toBe(Number(p[1]) > 1975);
  });
});

describe("viser, garder, chercher", () => {
  const spec = casPetit();
  const s = scene(spec, 720);
  const lecture = lireRelations(spec, etatInitial(spec));
  const premiere = spec.groupes.find(g => g.cle === MOLECULES)!.marques[0].cle;

  it("la visée : un anneau, une pastille avec le nom, un trait plus épais ; rien sans visée", () => {
    expect(dessinerLaVisee(s, VISEE_VIDE)).toBe("");
    const svg = dessinerLaVisee(s, { ...VISEE_VIDE, visee: premiere });
    expect(svg).toContain(`data-marque-visee="${premiere}"`);
    expect(svg).toContain(">Corps 1</text>");
    expect(svg).toContain("stroke-width:2.4");
    expect(svg).not.toContain("coule");
    const gardee = dessinerLaVisee(s, { ...VISEE_VIDE, gardee: premiere });
    expect(gardee).toContain(`data-marque-gardee="${premiere}"`);
    expect(dessinerLaVisee(s, { ...VISEE_VIDE, gardee: premiere, visee: premiere })).not.toContain("data-marque-gardee");
  });

  it("le trait d'une transformation visée coule dans son sens, et seulement lui", () => {
    const m = casMolecule();
    const sm = scene(m, 720);
    const sortant = sm.marques.find(p => p.secteur === DEVIENT)!.cle;
    const entrant = sm.marques.find(p => p.secteur === VIENT_DE)!.cle;
    expect(dessinerLaVisee(sm, { ...VISEE_VIDE, visee: sortant })).toContain('class="coule"');
    expect(dessinerLaVisee(sm, { ...VISEE_VIDE, visee: entrant })).toContain('class="coule vers-le-centre"');
    expect(dessinerLaVisee(sm, { ...VISEE_VIDE, gardee: sortant })).not.toContain("coule");
    expect(dessinerCorolle(m)).toContain("prefers-reduced-motion:reduce");
    expect(dessinerCorolle(m)).toContain('[data-mouvement="1"]');
  });

  it("les marques rapportées par les mêmes articles ; celles qu'un article soutient", () => {
    const memes = marquesDesMemesArticles(lecture, premiere);
    expect(memes.length).toBeGreaterThan(0);
    expect(memes).not.toContain(premiere);
    const siens = new Set(lecture.groupes.flatMap(g => g.marques).find(m => m.marque.cle === premiere)!.temoins);
    for (const cle of memes) expect(lecture.groupes.flatMap(g => g.marques).find(m => m.marque.cle === cle)!.temoins.some(t => siens.has(t))).toBe(true);
    const sansTemoin = s.marques.find(p => p.articles === 0)!.cle;
    expect(marquesDesMemesArticles(lecture, sansTemoin)).toEqual([]);
    const article = [...siens][0];
    const soutenues = marquesDUnArticle(lecture, article);
    expect(soutenues).toContain(premiere);
    expect(dessinerLaVisee(s, { ...VISEE_VIDE, reliees: soutenues }).match(/data-reliee=/g)).toHaveLength(soutenues.length);
    expect(phraseDesMemesArticles(29)).toBe("Restés clairs : 29 autres objets rapportés par ces mêmes articles. Cela ne dit rien d'un lien entre eux.");
    expect(phraseDesMemesArticles(1)).toBe("Restés clairs : 1 autre objet rapporté par ces mêmes articles. Cela ne dit rien d'un lien entre eux.");
  });

  it("« 22 articles, de 1963 à 2010 »", () => {
    expect(phraseDesArticles([1963, 2010, ...Array(20).fill(1990)])).toBe("22 articles, de 1963 à 2010");
    expect(phraseDesArticles([1990])).toBe("1 article, 1990");
    expect(phraseDesArticles([1990, null])).toBe("2 articles, 1990, dont 1 sans date");
    expect(phraseDesArticles([null])).toBe("1 article, sans date");
    expect(phraseDesArticles([])).toBe("aucun article");
  });

  it("le clavier : par catégorie, puis par témoins, puis par nom ; ↑ ↓ changent de catégorie", () => {
    const ordre = ordreDeParcours(s);
    expect(ordre).toHaveLength(60);
    expect(new Set(ordre).size).toBe(60);
    const rangs = ordre.map(c => s.secteurs.findIndex(x => x.cle === place(s, c).secteur));
    expect(rangs).toEqual([...rangs].sort((a, b) => a - b));
    const molecules = ordre.filter(c => place(s, c).secteur === MOLECULES).map(c => place(s, c).articles);
    expect(molecules).toEqual([...molecules].sort((a, b) => b - a));
    expect(marqueVoisine(s, null, { pas: 1 })).toBe(ordre[0]);
    expect(marqueVoisine(s, null, { pas: -1 })).toBe(ordre[59]);
    expect(marqueVoisine(s, ordre[0], { pas: 1 })).toBe(ordre[1]);
    expect(marqueVoisine(s, ordre[0], { pas: -1 })).toBe(ordre[59]);
    expect(marqueVoisine(s, ordre[59], { pas: 1 })).toBe(ordre[0]);
    const suivante = marqueVoisine(s, ordre[0], { secteur: 1 })!;
    expect(place(s, suivante).secteur).toBe(PREPARATIONS);
    expect(place(s, marqueVoisine(s, ordre[0], { secteur: -1 })!).secteur).toBe(MARQUEURS);
    expect(marqueVoisine(scene(casVide(), 720), null, { pas: 1 })).toBeNull();
  });

  it("chercher dans la figure : sans casse ni accents, les plus attestées d'abord ; rien pour un champ vide", () => {
    expect(chercherDansLaCorolle(s, "")).toEqual([]);
    expect(chercherDansLaCorolle(s, "  ")).toEqual([]);
    expect(chercherDansLaCorolle(s, "VARIETE").map(c => place(s, c).nom).sort()).toEqual(["Variété 1", "Variété 2", "Variété 3"]);
    expect(chercherDansLaCorolle(s, "Inventee").map(c => place(s, c).nom)).toEqual(["Herbe d'essai var. inventée"]);
    const corps = chercherDansLaCorolle(s, "corps");
    expect(corps).toHaveLength(29);
    expect(corps[0]).toBe(premiere);
    expect(dessinerLaVisee(s, { ...VISEE_VIDE, cerclees: corps }).match(/data-cerclee=/g)).toHaveLength(29);
    expect(chercherDansLaCorolle(s, "introuvable")).toEqual([]);
  });

  it("un toucher garde la marque la plus proche, à 24 px près ; un point dit son secteur", () => {
    const p = place(s, premiere);
    const [x, y] = pointDUnePlace(s.geometrie, p);
    expect(marqueLaPlusProche(s, x + 3, y - 2)?.cle).toBe(premiere);
    expect(marqueLaPlusProche(s, s.geometrie.cx, s.geometrie.cy)).toBeNull();
    expect(marqueLaPlusProche(s, -100, -100)).toBeNull();
    expect(secteurDUnPoint(s, x, y)?.cle).toBe(MOLECULES);
    expect(secteurDUnPoint(s, s.geometrie.cx, s.geometrie.cy)).toBeNull();
    expect(secteurDUnPoint(s, s.geometrie.cx, s.geometrie.cy - s.geometrie.R + 10)).toBeNull();
  });
});

describe("changer de centre, en deux temps", () => {
  const spec = casPetit();
  const s = scene(spec, 720);
  const choisie = s.marques.find(p => p.type === "molécule" && p.articles === 9)!;

  it("le passage : d'où l'on vient, où l'on va, l'angle et la distance en part du rayon ; huit secondes", () => {
    const passage = passageDepuis(s, choisie.cle, 1000)!;
    expect(passage).toEqual({ de: { type: "plante", id: 7, nom: "Herbe d'essai" }, vers: { type: "molécule", id: choisie.id, nom: choisie.nom }, angle: choisie.angle, part: choisie.distance / s.geometrie.R, heure: 1000 });
    expect(passageDepuis(s, "inconnue", 1000)).toBeNull();
    expect(AGE_MAX_D_UN_PASSAGE).toBe(8000);
    const centre = { type: "molécule", id: choisie.id };
    expect(passageValable(passage, centre, 1000 + 7999)).toBe(true);
    expect(passageValable(passage, centre, 1000 + 8000)).toBe(false);
    expect(passageValable(passage, { type: "molécule", id: 999 }, 2000)).toBe(false);
    expect(passageValable(passage, { type: "plante", id: choisie.id }, 2000)).toBe(false);
    expect(passageValable(null, centre, 2000)).toBe(false);
  });

  it("A : la marque choisie vient au centre et devient le cœur ; l'ancien cœur part vers le point opposé et rapetisse", () => {
    const g = s.geometrie;
    const lire = (svg: string, quoi: string) => /cx="([\d.-]+)" cy="([\d.-]+)" r="([\d.-]+)"/.exec(new RegExp(`<circle [^>]*data-${quoi}="1"[^>]*>`).exec(svg)![0])!.slice(1).map(Number);
    const [x, y] = pointDUnePlace(g, choisie);
    const debut = dessinerLeDepart(s, choisie.cle, 0);
    const arrondi = (v: number) => Math.round(v * 100) / 100;
    expect(lire(debut, "nouveau-coeur")).toEqual([x, y, choisie.rayon].map(arrondi));
    expect(lire(debut, "ancien-coeur")).toEqual([g.cx, g.cy, g.r0].map(arrondi));
    const fin = dessinerLeDepart(s, choisie.cle, 1);
    const nouveau = lire(fin, "nouveau-coeur");
    expect(nouveau[0]).toBeCloseTo(g.cx, 1);
    expect(nouveau[1]).toBeCloseTo(g.cy, 1);
    expect(nouveau[2]).toBe(arrondi(g.r0));
    const ancien = lire(fin, "ancien-coeur");
    const [ox, oy] = pointDUnePlace(g, { angle: choisie.angle + Math.PI, distance: choisie.distance });
    expect(ancien[0]).toBeCloseTo(ox, 1);
    expect(ancien[1]).toBeCloseTo(oy, 1);
    expect(ancien[2]).toBeLessThan(5);
    expect(fin).toContain(`>${choisie.nom}</text>`);
    expect(fin).toContain(">Herbe d&#39;essai</text>");
    expect(dessinerLeDepart(s, "inconnue", 0.5)).toBe("");
  });

  it("B : la marque de l'ancien centre part du point opposé et rejoint sa place le long du cercle, par le plus court", () => {
    const molecule = casMolecule();
    const arrivee = scene(molecule, 720);
    const cible = arrivee.marques[4];
    const passage = { de: { type: cible.type, id: cible.id, nom: cible.nom }, vers: { type: "molécule", id: 7, nom: "Corps d'essai" }, angle: 0.4, part: 0.5, heure: 0 };
    const depart = imageDeDepart(arrivee, passage);
    expect(depart.marques).toEqual([{ cle: cible.cle, angle: 0.4 + Math.PI, distance: 0.5 * arrivee.geometrie.R, rayon: expect.any(Number), opacite: 1, presence: "reste" }]);
    const milieu = interpolerLesScenes(depart, arrivee, 0.5);
    const m = milieu.marques.find(x => x.cle === cible.cle)!;
    expect(m.angle).toBeCloseTo(0.4 + Math.PI + plusCourt(0.4 + Math.PI, cible.angle) / 2, 10);
    expect(m.distance).toBeCloseTo((0.5 * arrivee.geometrie.R + cible.distance) / 2, 10);
    expect(m.opacite).toBe(1);
    // Les autres paraissent à leur place, les noms en dernier.
    for (const autre of milieu.marques.filter(x => x.cle !== cible.cle)) expect(autre).toMatchObject({ presence: "entre", opacite: 0 });
    expect(milieu.decor.nouveau).toBe(0);
    expect(interpolerLesScenes(depart, arrivee, 1)).toEqual(imageDUneScene(arrivee));
    // L'ancien centre n'a pas de marque dans la nouvelle figure : rien ne voyage.
    expect(imageDeDepart(arrivee, { ...passage, de: { type: "plante", id: 99999, nom: "Ailleurs" } }).marques).toEqual([]);
  });

  it("en attendant la lecture, le cadre montre le cœur et le point d'où l'on vient", () => {
    const passage = passageDepuis(s, choisie.cle, 0)!;
    const svg = dessinerLAttente(720, passage);
    expect(svg).toContain(`data-point-du-passage="plante:7"`);
    expect(svg).toContain(`>${choisie.nom}</text>`);
    expect(svg).toContain(`height="${Math.round(s.geometrie.hauteur * 100) / 100}"`);
    expect(dessinerLAttente(720, passage)).toBe(svg);
  });
});

describe("10. le lecteur de transitions", () => {
  const spec = casPetit();
  const etatB = appliquer(spec, etatInitial(spec), { action: "exclure", cible: { genre: "sigle", sigle: "L" } });
  const [sA, sB, sO] = [scene(spec, 720), scene(spec, 720, etatB), scene(spec, 720, undefined, { ouvert: TERROIRS })];
  const taille = { nom: "figure" as const, largeur: 720 };
  const [svgA, svgB, svgO] = [dessinerCorolle(spec, taille), dessinerCorolle(spec, taille, etatB), dessinerCorolle(spec, taille, undefined, { ouvert: TERROIRS })];
  const monter = () => {
    const document = new FauxDocument();
    const horloge = new FausseHorloge();
    return { document, horloge, lecteur: new LecteurDeLaCorolle(document.hote as unknown as HTMLElement, horloge) };
  };
  const bougee = sA.marques.find(p => place(sB, p.cle).distance !== p.distance)!;
  const cx = (document: FauxDocument, cle: string) => Number(document.hote.querySelector(`g[data-marque="${cle}"] .marque`)!.getAttribute("cx"));

  it("le faux document lit le dessin : soixante marques, leurs traits, le cœur", () => {
    const { document } = monter();
    document.hote.innerHTML = svgA;
    expect(document.hote.querySelectorAll("g[data-marque]")).toHaveLength(60);
    expect(document.hote.querySelectorAll("path[data-trait]")).toHaveLength(sA.marques.filter(p => p.trait).length);
    expect(document.hote.querySelector("g[data-centre]")).not.toBeNull();
    expect(document.hote.innerHTML).toBe(svgA);
  });

  it("mouvement éteint : après un changement, le document égale dessinerCorolle, tout de suite", () => {
    const { document, horloge, lecteur } = monter();
    lecteur.montrer(svgA, sA, { mouvement: false, duree: 520 });
    expect(document.hote.innerHTML).toBe(svgA);
    let fini = 0;
    lecteur.montrer(svgB, sB, { mouvement: false, duree: 520, fin: () => fini++ });
    expect(document.hote.innerHTML).toBe(svgB);
    expect(document.hote.innerHTML).toBe(dessinerCorolle(spec, taille, etatB));
    expect(horloge.enAttente).toBe(0);
    expect(lecteur.enMouvement).toBe(false);
    expect(fini).toBe(1);
    expect(document.poses).toEqual([]);
  });

  it("mouvement allumé, horloge simulée : la marque va de sa place à la nouvelle, et à la fin le document égale dessinerCorolle", () => {
    const { document, horloge, lecteur } = monter();
    // Aucun mouvement au premier affichage.
    lecteur.montrer(svgA, sA, { mouvement: true, duree: 520 });
    expect(document.hote.innerHTML).toBe(svgA);
    expect(horloge.enAttente).toBe(0);
    const depart = cx(document, bougee.cle);
    let fini = 0;
    lecteur.montrer(svgB, sB, { mouvement: true, duree: 520, fin: () => fini++ });
    expect(lecteur.enMouvement).toBe(true);
    expect(document.hote.innerHTML).not.toBe(svgB);
    expect(cx(document, bougee.cle)).toBeCloseTo(depart, 1);
    horloge.avancer(260);
    const [xa, xb] = [pointDUnePlace(sA.geometrie, place(sA, bougee.cle))[0], pointDUnePlace(sB.geometrie, place(sB, bougee.cle))[0]];
    const milieu = cx(document, bougee.cle);
    expect(Math.abs(milieu - (xa + xb) / 2)).toBeLessThan(Math.abs(xb - xa) / 4 + 0.02);
    expect(fini).toBe(0);
    horloge.avancer(300);
    expect(document.hote.innerHTML).toBe(svgB);
    expect(document.hote.innerHTML).toBe(dessinerCorolle(spec, taille, etatB));
    expect(lecteur.enMouvement).toBe(false);
    expect(horloge.enAttente).toBe(0);
    expect(fini).toBe(1);
  });

  it("le lecteur ne pose que transform, opacity, r, cx, cy et d", () => {
    const { document, horloge, lecteur } = monter();
    lecteur.montrer(svgA, sA, { mouvement: true, duree: 850 });
    lecteur.montrer(svgO, sO, { mouvement: true, duree: 850 });
    horloge.avancer(400);
    lecteur.montrer(svgB, sB, { mouvement: true, duree: 520 });
    horloge.avancer(900);
    expect(document.poses.length).toBeGreaterThan(100);
    expect([...new Set(document.poses)].sort()).toEqual(expect.arrayContaining(["cx", "cy", "d", "opacity"]));
    for (const nom of new Set(document.poses)) expect(["transform", "opacity", "r", "cx", "cy", "d"]).toContain(nom);
    expect(document.hote.innerHTML).toBe(svgB);
  });

  it("le départ (A) : la vue glisse d'un bloc, les deux cœurs se croisent, puis la page navigue, une fois", () => {
    const { document, horloge, lecteur } = monter();
    lecteur.montrer(svgA, sA, { mouvement: true, duree: 520 });
    const choisie = sA.marques.find(p => p.articles >= 2)!;
    let parti = 0;
    lecteur.partir(choisie.cle, DUREES.centre, () => parti++);
    expect(lecteur.enDepart).toBe(true);
    expect(parti).toBe(0);
    expect(document.hote.querySelector('g[data-visee] circle[data-nouveau-coeur="1"]')).not.toBeNull();
    horloge.avancer(DUREES.centre / 2);
    expect(parti).toBe(0);
    expect(document.hote.querySelector("g.marques")!.getAttribute("transform")).toMatch(/^translate\(/);
    expect(Number(document.hote.querySelector("g.marques")!.getAttribute("opacity"))).toBeLessThan(0.2);
    horloge.avancer(DUREES.centre);
    expect(parti).toBe(1);
    expect(lecteur.enDepart).toBe(false);
    expect(horloge.enAttente).toBe(0);
    // À la fin, la marque choisie est au centre, à la taille du cœur ; l'ancien cœur est au point opposé.
    const [nouveau, ancien] = ['circle[data-nouveau-coeur="1"]', 'circle[data-ancien-coeur="1"]'].map(sel => document.hote.querySelector(`g[data-visee] ${sel}`)!);
    expect(Number(nouveau.getAttribute("cx"))).toBeCloseTo(sA.geometrie.cx, 1);
    expect(Number(nouveau.getAttribute("cy"))).toBeCloseTo(sA.geometrie.cy, 1);
    expect(Number(nouveau.getAttribute("r"))).toBeCloseTo(sA.geometrie.r0, 1);
    const [ox, oy] = pointDUnePlace(sA.geometrie, { angle: choisie.angle + Math.PI, distance: choisie.distance });
    expect(Number(ancien.getAttribute("cx"))).toBeCloseTo(ox, 1);
    expect(Number(ancien.getAttribute("cy"))).toBeCloseTo(oy, 1);
    for (const nom of new Set(document.poses)) expect(["transform", "opacity", "r", "cx", "cy", "d"]).toContain(nom);
  });

  it("le départ d'une marque absente, ou sans durée : la page navigue tout de suite", () => {
    const { horloge, lecteur } = monter();
    lecteur.montrer(svgA, sA, { mouvement: true, duree: 520 });
    let parti = 0;
    lecteur.partir("pas une marque", DUREES.centre, () => parti++);
    lecteur.partir(sA.marques[0].cle, 0, () => parti++);
    expect(parti).toBe(2);
    expect(horloge.enAttente).toBe(0);
  });

  it("l'arrivée (B) sans marque pour l'ancien centre : son point s'efface, et le document final est celui de la scène", () => {
    const { document, horloge, lecteur } = monter();
    const passage: Passage = { de: { type: "plante", id: 987654, nom: "Ancienne fiche" }, vers: { type: "plante", id: spec.centre.id, nom: spec.centre.nom }, angle: 1, part: 0.5, heure: 0 };
    expect(marqueDeLAncienCentre(sA, passage)).toBeNull();
    lecteur.montrer(svgA, sA, { mouvement: true, duree: DUREES.centre, depart: imageDeDepart(sA, passage), fantome: pointDuPassage(sA.geometrie, passage) });
    expect(lecteur.enMouvement).toBe(true);
    expect(document.hote.querySelector("g[data-visee] circle[data-point-du-passage]")).not.toBeNull();
    horloge.avancer(DUREES.centre * 0.4);
    expect(Number(document.hote.querySelector("g[data-visee]")!.getAttribute("opacity"))).toBe(0);
    horloge.avancer(DUREES.centre);
    expect(document.hote.innerHTML).toBe(svgA);
  });

  it("un changement pendant un mouvement repart des places en cours", () => {
    const { document, horloge, lecteur } = monter();
    lecteur.montrer(svgA, sA, { mouvement: true, duree: 850 });
    lecteur.montrer(svgO, sO, { mouvement: true, duree: 850 });
    horloge.avancer(425);
    const cle = sA.marques.find(p => Math.abs(pointDUnePlace(sO.geometrie, place(sO, p.cle))[0] - pointDUnePlace(sA.geometrie, p)[0]) > 30)!.cle;
    const enRoute = cx(document, cle);
    expect(enRoute).not.toBeCloseTo(pointDUnePlace(sA.geometrie, place(sA, cle))[0], 0);
    let finis = 0;
    lecteur.montrer(svgA, sA, { mouvement: true, duree: 850, fin: () => finis++ });
    expect(cx(document, cle)).toBeCloseTo(enRoute, 1);
    horloge.avancer(900);
    expect(document.hote.innerHTML).toBe(svgA);
    expect(finis).toBe(1);
  });

  it("le décor d'avant s'efface, celui d'après revient ; les marques qui sortent s'effacent", () => {
    const { document, horloge, lecteur } = monter();
    const cle = spec.groupes.find(g => g.cle === MOLECULES)!.marques[0].cle;
    const etatSans = appliquer(spec, etatInitial(spec), { action: "masquer", cible: { genre: "marque", cle } });
    const [sSans, svgSans] = [scene(spec, 720, etatSans), dessinerCorolle(spec, taille, etatSans)];
    lecteur.montrer(svgA, sA, { mouvement: true, duree: 520 });
    lecteur.montrer(svgSans, sSans, { mouvement: true, duree: 520 });
    expect(document.hote.querySelectorAll("g[data-marque]")).toHaveLength(60);
    expect(document.hote.querySelector(`g[data-marque="${cle}"]`)!.getAttribute("opacity")).toBe("1");
    horloge.avancer(200);
    expect(document.hote.querySelector(`g[data-marque="${cle}"]`)!.getAttribute("opacity")).toBe("0");
    expect(document.hote.querySelectorAll("g.decor")).toHaveLength(2);
    horloge.avancer(400);
    expect(document.hote.innerHTML).toBe(svgSans);
    expect(document.hote.querySelectorAll("g[data-marque]")).toHaveLength(59);
    expect(document.hote.querySelectorAll("g.decor")).toHaveLength(1);
  });

  it("aucun mouvement quand la largeur change, quand le centre change, ni pour un dessin sans scène", () => {
    const { document, horloge, lecteur } = monter();
    lecteur.montrer(svgA, sA, { mouvement: true, duree: 520 });
    const large = dessinerCorolle(spec, { nom: "figure", largeur: 960 });
    lecteur.montrer(large, scene(spec, 960), { mouvement: true, duree: 520 });
    expect(document.hote.innerHTML).toBe(large);
    const autre = casMolecule();
    lecteur.montrer(dessinerCorolle(autre, { nom: "figure", largeur: 960 }), scene(autre, 960), { mouvement: true, duree: 520 });
    expect(document.hote.innerHTML).toBe(dessinerCorolle(autre, { nom: "figure", largeur: 960 }));
    const anneaux = dessinerGraphe(spec);
    lecteur.montrer(anneaux, null, { mouvement: true, duree: 520 });
    expect(document.hote.innerHTML).toBe(anneaux);
    lecteur.montrer(svgA, sA, { mouvement: true, duree: 520 });
    expect(document.hote.innerHTML).toBe(svgA);
    expect(horloge.enAttente).toBe(0);
    expect(document.poses).toEqual([]);
  });

  it("l'arrivée d'un passage : le lecteur part de l'image donnée, même au premier affichage ; arrêter saute à la fin", () => {
    const { document, horloge, lecteur } = monter();
    const cible = sA.marques[5];
    const depart = imageDeDepart(sA, { de: { type: cible.type, id: cible.id, nom: cible.nom }, vers: { type: "plante", id: 7, nom: "Herbe d'essai" }, angle: 1, part: 0.5, heure: 0 });
    lecteur.montrer(svgA, sA, { mouvement: true, duree: 600, depart });
    expect(lecteur.enMouvement).toBe(true);
    const [x0] = pointDUnePlace(sA.geometrie, { angle: 1 + Math.PI, distance: 0.5 * sA.geometrie.R });
    expect(cx(document, cible.cle)).toBeCloseTo(x0, 1);
    expect(document.hote.querySelector(`g[data-marque="${sA.marques[6].cle}"]`)!.getAttribute("opacity")).toBe("0");
    horloge.avancer(100);
    lecteur.arreter();
    expect(document.hote.innerHTML).toBe(svgA);
    expect(horloge.enAttente).toBe(0);
  });
});

// ——— Retouches du 1er janvier ———

describe("retouche 1 : dans la corolle, un énoncé se nomme par sa phrase", () => {
  const spec = casEnonces();
  const cle = (i: number) => `${ENONCES}|énoncé:${300 + i}`;
  const marqueDe = (i: number) => spec.groupes.find(g => g.cle === ENONCES)!.marques.find(m => m.id === 300 + i)!;
  const couche = (svg: string, debut: string, fin: string) => svg.slice(svg.indexOf(debut), svg.indexOf(fin));

  it("la spécification garde la clé dans `nom`, la phrase dans le détail « affirmation »", () => {
    expect(marqueDe(1).nom).toBe(cleDEnonce(1));
    expect(marqueDe(1).details.find(d => d.cle === "affirmation")?.valeur).toBe("Herbe d'essai — pousse au bord des routes");
  });

  it("nomDeLaMarque : la phrase d'un énoncé ; sans ce détail, ou vide, son `nom` ; pour tout autre type, son `nom`", () => {
    expect(nomDeLaMarque(marqueDe(1))).toBe("Herbe d'essai — pousse au bord des routes");
    expect(nomDeLaMarque(marqueDe(2))).toBe("Herbe d'essai sent le foin coupé");
    expect(nomDeLaMarque(marqueDe(3))).toBe(cleDEnonce(3));
    expect(nomDeLaMarque(marqueDe(4))).toBe(cleDEnonce(4));
    const molecule = spec.groupes.find(g => g.cle === MOLECULES)!.marques[0];
    expect(molecule.details.some(d => d.cle === "affirmation")).toBe(true);
    expect(nomDeLaMarque(molecule)).toBe("Corps 1");
  });

  it("la marge écrit l'objet de « sujet — objet », et « … » quand la phrase commence par le nom du centre", () => {
    const s = scene(spec, 960);
    const enMarge = (c: string) => s.noms.find(x => x.genre === "nom" && x.cle === c)?.texte;
    expect(enMarge(cle(1))).toBe("pousse au bord des routes");
    expect(enMarge(cle(2))).toBe("… sent le foin coupé");
    // Sans phrase, la clé reste le nom.
    expect(enMarge(cle(3))).toBe(cleDEnonce(3));
    expect(enMarge(cle(4))).toBe(cleDEnonce(4));
    expect(enMarge(`${MOLECULES}|molécule:1`)).toBe("Corps 1");
    expect(place(s, cle(1)).nom).toBe("Herbe d'essai — pousse au bord des routes");
    expect(place(s, `${MOLECULES}|molécule:1`).nom).toBe("Corps 1");
  });

  it("chercher « routes » le trouve ; chercher sa clé ne trouve rien", () => {
    const s = scene(spec, 960);
    expect(chercherDansLaCorolle(s, "routes")).toEqual([cle(1)]);
    expect(chercherDansLaCorolle(s, "FOIN coupe")).toEqual([cle(2)]);
    expect(chercherDansLaCorolle(s, cleDEnonce(1))).toEqual([]);
    expect(chercherDansLaCorolle(s, cleDEnonce(3))).toEqual([cle(3)]);
  });

  it("sa clé n'est dans aucun texte des couches des noms et de la visée, ni dans le départ vers un autre centre", () => {
    for (const largeur of [720, 960]) {
      const { svg, scene: s } = figureDeLaCorolle(spec, largeur);
      const noms = couche(svg, '<g class="noms">', '<g class="traits">');
      // À 720 px, la marge coupe la phrase ; à 960 px, elle tient entière.
      expect(lisible(noms)).toContain(largeur === 960 ? "pousse au bord des routes" : "pousse au bord des…");
      for (const i of [1, 2]) expect(noms).not.toContain(cleDEnonce(i));
      const visee = dessinerLaVisee(s, { visee: cle(1), gardee: cle(2), reliees: [cle(1)], cerclees: [cle(1), cle(2)] });
      // Lot X2b : la pastille écrit le même nom que la marge, l'objet de « sujet — objet ».
      expect(lisible(visee)).toContain("pousse au bord des routes");
      expect(lisible(visee)).not.toContain("Herbe d'essai —");
      for (const i of [1, 2]) expect(visee).not.toContain(cleDEnonce(i));
      expect(dessinerLeDepart(s, cle(1), 1)).not.toContain(cleDEnonce(1));
      expect(passageDepuis(s, cle(1), 0)?.vers.nom).toBe("Herbe d'essai — pousse au bord des routes");
    }
    // La planche : les noms de marge de sa corolle suivent.
    const planche = dessinerCorolle(spec, "planche");
    const nomsDeLaPlanche = couche(planche, '<g class="noms">', '<g class="traits">');
    expect(nomsDeLaPlanche).toContain("pousse au bord");
    for (const i of [1, 2]) expect(nomsDeLaPlanche).not.toContain(cleDEnonce(i));
  });

  it("l'ordre du clavier range par la phrase, pas par la clé", () => {
    const s = scene(spec, 960);
    const ordre = ordreDeParcours(s).filter(c => c.startsWith(ENONCES));
    // Deux articles d'abord ; puis, à égalité, l'ordre des noms : « ENO-ESSAI-3 », « ENO-ESSAI-4 », « Herbe d'essai sent… ».
    expect(ordre).toEqual([cle(1), cle(3), cle(4), cle(2)]);
  });

  it("la spécification, la liste et les anneaux ne changent pas : la clé reste leur nom", () => {
    const avant = JSON.stringify(spec);
    dessinerCorolle(spec, { nom: "figure", largeur: 960 });
    expect(JSON.stringify(spec)).toBe(avant);
    expect(lireRelations(spec, etatInitial(spec)).groupes.find(g => g.groupe.cle === ENONCES)!.marques.map(m => m.marque.nom)).toEqual([1, 2, 3, 4].map(cleDEnonce));
    expect(dessinerGraphe(spec, { nom: "figure", largeur: 960 })).toContain(cleDEnonce(1));
  });
});

describe("retouche 2 : le titre d'une catégorie garde son nombre", () => {
  /** Le nombre écrit à la fin d'un titre, après « · » ; null si le titre ne finit pas ainsi. */
  const nombreDe = (titre: string) => {
    const fin = / · ([\d\s]+)$/u.exec(titre);
    return fin ? Number(fin[1].replace(/\s/gu, "")) : null;
  };
  const titres = (s: SceneDeLaCorolle) => s.noms.filter(x => x.genre === "tete");
  const attendus = (s: SceneDeLaCorolle) => new Map<string, number>([...s.secteurs.map(x => [x.cle, x.total] as const), ...(s.vides ? [["vides", s.vides.loges.length] as const] : [])]);

  for (const [nom, spec] of [
    ["dense", casDense()],
    ["dense, 919", casDense(919)],
    ["titres longs", casTitresLongs()],
    ["petit", casPetit()],
  ] as const)
    for (const largeur of [600, 720, 960])
      it(`${nom}, ${largeur} px : chaque titre finit par « · » et son nombre, dans le nombre de lettres permis`, () => {
        for (const ouvert of [null, MOLECULES]) {
          const s = scene(spec, largeur, undefined, { ouvert });
          const t = titres(s);
          expect(t.length).toBeGreaterThan(0);
          const lettres = Math.max(3, Math.floor((s.geometrie.marge - 28) / (TEXTE.marge * 0.6)));
          for (const x of t) {
            expect(nombreDe(x.texte), `${x.cle} : « ${x.texte} »`).toBe(attendus(s).get(x.cle));
            expect([...x.texte].length, x.texte).toBeLessThanOrEqual(lettres);
          }
        }
      });

  it("un titre trop long perd la fin de son nom, pas son nombre : « … · 12 »", () => {
    const s = scene(casTitresLongs(), 600);
    const coupes = titres(s).filter(x => x.texte.includes("…"));
    expect(coupes.length).toBeGreaterThan(0);
    for (const x of coupes) expect(x.texte).toMatch(/\S… · [\d\s]+$/u);
    // Un titre qui tient n'est pas coupé.
    expect(titres(s).map(x => x.texte)).toContain("Molécules · 30");
    expect(titres(scene(casTitresLongs(), 960)).map(x => x.texte)).toContain("Préparations · 12");
  });
});

// ——— Lot X2b ———

describe("lot X2b, 1 : un liseré de la couleur du fond autour des marques pleines", () => {
  const fond = couleur(VARIABLE_FOND);
  const teinte = teinteDe("moléculaire");
  const epaisseur = (r: number) => Math.round(Math.min(1.4, Math.max(0.4, 0.32 * r)) * 100) / 100;
  /** Le style d'une marque pleine avant le lot X2b. */
  const avant = (style: string) => style.replace(/;stroke:[^;]+;stroke-width:[\d.]+;paint-order:stroke$/, ";stroke:none");
  const estPleine = (p: PlaceDeMarque) => p.appui && p.sigle !== null && CONTOURS[p.sigle].plein;

  it("le style d'une marque pleine porte le trait du fond, peint sous le plein ; 0,32 × rayon, de 0,4 à 1,4 px", () => {
    for (const sigle of ["V", "L"] as const)
      for (const r of [1.2, 1.5, 2, 3.4, 4.4, 6])
        expect(styleDeLaMarque(sigle, teinte, r)).toBe(`fill:${teinte};stroke:${fond};stroke-width:${epaisseur(r)};paint-order:stroke`);
    expect(epaisseurDuLisere(1)).toBe(0.4);
    expect(epaisseurDuLisere(2)).toBe(0.64);
    expect(epaisseurDuLisere(4.4)).toBe(1.4);
    expect(epaisseurDuLisere(3.4)).toBe(1.09);
    expect(epaisseurDuLisere(10)).toBe(1.4);
  });

  it("le style d'une marque creuse et celui d'une marque sans appui ne changent pas", () => {
    expect(styleDeLaMarque("B", teinte, 4.4)).toBe(`fill:${fond};stroke:${teinte};stroke-width:1.1`);
    expect(styleDeLaMarque("H", teinte, 4.4)).toBe(`fill:${fond};stroke:${teinte};stroke-width:1.1;stroke-dasharray:4.84 3.08`);
    expect(styleDeLaMarque("N", teinte, 4.4)).toBe("fill:var(--background);stroke:var(--primary);stroke-width:1.1");
    for (const sigle of ["P", "D"] as const) expect(styleDeLaMarque(sigle, teinte, 4.4)).toBe(`fill:${fond};stroke:${teinte};stroke-width:1.1;stroke-dasharray:1.76 2.42;stroke-opacity:0.55`);
    expect(styleDeLaMarque("B", teinte, 1.2)).toBe(`fill:${fond};stroke:${teinte};stroke-width:0.5`);
    expect(styleDeLaMarqueSansAppui()).toBe("fill:var(--background);stroke:var(--muted-foreground);stroke-width:0.8;stroke-dasharray:0.6 1.6;stroke-opacity:0.8;stroke-linecap:butt");
    for (const s of ["B", "H", "N", "P", "D"] as const) expect(styleDeLaMarque(s, teinte, 3)).not.toContain("paint-order");
  });

  // L'empreinte de chaque scène, relevée sur `main` à eabaa6c, avant le lot : aucune place ne bouge.
  const AVANT: Record<string, Record<number, string>> = {
    dense: { 320: "186c0ca06c95e307", 720: "a44cdf9147ea7784", 960: "47b983a16a759fb0" },
    "dense, 919": { 320: "bbc733b499666e5b", 720: "943d3c344be62e53", 960: "6bde5e25f660a3be" },
    petit: { 320: "75d55d85b7f1a958", 720: "39b0770d27bd5421", 960: "3e4aa03117c701f8" },
    molécule: { 320: "2a504b550305e480", 720: "36c1b0be977f37d5", 960: "7c600560aad964fa" },
  };
  const SPECS: Record<string, () => SpecRelations> = { dense: () => casDense(), "dense, 919": () => casDense(919), petit: casPetit, molécule: casMolecule };
  const PLEINES: Record<string, number> = { dense: 339, "dense, 919": 419, petit: 28, molécule: 8 };

  for (const [nom, spec] of Object.entries(SPECS))
    for (const largeur of LARGEURS)
      it(`${nom}, ${largeur} px : la scène est celle d'avant, au style des marques pleines près`, () => {
        const s = scene(spec(), largeur);
        const pleines = s.marques.filter(estPleine);
        expect(pleines.length).toBe(PLEINES[nom]);
        // Chaque marque pleine, disque ou losange, porte le liseré de son rayon ; aucune autre.
        for (const p of s.marques) {
          if (estPleine(p)) expect(p.style, p.cle).toMatch(new RegExp(`^fill:[^;]+;stroke:${fond.replace(/[()]/g, "\\$&")};stroke-width:${epaisseur(p.rayon)};paint-order:stroke$`));
          else expect(p.style, p.cle).not.toContain("paint-order");
        }
        const commeAvant = { ...s, marques: s.marques.map(p => (estPleine(p) ? { ...p, style: avant(p.style) } : p)) };
        expect(createHash("sha256").update(JSON.stringify(commeAvant)).digest("hex").slice(0, 16)).toBe(AVANT[nom][largeur]);
      });

  it("un losange plein reçoit le même liseré qu'un disque", () => {
    const s = scene(casEnonces(), 960);
    const losange = s.marques.find(p => p.forme === "losange" && estPleine(p))!;
    expect(losange.style).toBe(`fill:${couleur("--primary")};stroke:${fond};stroke-width:${epaisseur(losange.rayon)};paint-order:stroke`);
    const svg = dessinerCorolle(casEnonces(), { nom: "figure", largeur: 960 });
    expect(svg).toContain(`style="${losange.style}"`);
  });

  it("le liseré est dit près du plein et du creux ; l'export ne garde aucune variable", () => {
    expect(LISERE).toBe("Un liseré de la couleur du fond détache chaque marque pleine : deux marques qui se recouvrent restent deux marques.");
    expect(PLEIN_ET_CREUX).not.toContain("liseré");
    const exporte = exporterSvg(dessinerCorolle(casPetit(), { nom: "figure", largeur: 960 }), { [VARIABLE_FOND]: "#ffffff" });
    expect(exporte).not.toContain("var(");
    expect(exporte).toContain("paint-order:stroke");
  });
});

describe("lot X2b, 2 : la pastille dit le même nom que la marge", () => {
  const spec = casEnonces();
  const s = scene(spec, 960);
  const pastille = (cle: string, etat: "visee" | "gardee" = "visee") => {
    const svg = dessinerLaVisee(s, { ...VISEE_VIDE, [etat]: cle });
    return /<text[^>]*class="pastille"[^>]*>([^<]*)<\/text>/.exec(svg)?.[1].replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  };
  const enonce = (i: number) => `${ENONCES}|énoncé:${300 + i}`;
  const variete = `${VARIETES}|plante:201`;
  const molecule = `${MOLECULES}|molécule:1`;

  it("un énoncé « Herbe d'essai — pousse au bord des routes », centre « Herbe d'essai » : « pousse au bord des routes »", () => {
    expect(pastille(enonce(1))).toBe("pousse au bord des routes");
    expect(pastille(enonce(1), "gardee")).toBe("pousse au bord des routes");
    expect(pastille(enonce(2))).toBe("… sent le foin coupé");
  });

  it("une variété « Herbe d'essai var. haute » : « … var. haute »", () => {
    expect(place(s, variete).nom).toBe("Herbe d'essai var. haute");
    expect(pastille(variete)).toBe("… var. haute");
  });

  it("une molécule : son nom, inchangé", () => {
    expect(pastille(molecule)).toBe("Corps 1");
    expect(pastille(enonce(3))).toBe(cleDEnonce(3));
  });

  it("pour toute marque nommée en marge, la pastille et la marge disent le même nom, à la coupe près", () => {
    for (const [cas, largeur] of [[casEnonces(), 960], [casPetit(), 960], [casMolecule(), 720]] as const) {
      const sc = scene(cas, largeur);
      const lettres = Math.max(3, Math.floor((sc.geometrie.marge - 28) / (TEXTE.marge * 0.56)));
      const noms = sc.noms.filter(x => x.genre === "nom");
      expect(noms.length).toBeGreaterThan(0);
      for (const x of noms) {
        const p = place(sc, x.cle);
        const entier = enMarge(p.type, p.nom, sc.centre.nom);
        const ecrit = /<text[^>]*class="pastille"[^>]*>([^<]*)<\/text>/.exec(dessinerLaVisee(sc, { ...VISEE_VIDE, visee: x.cle }))![1].replace(/&#39;/g, "'").replace(/&amp;/g, "&");
        expect(ecrit).toBe([...entier].length <= 34 ? entier : `${[...entier].slice(0, 33).join("").trimEnd()}…`);
        expect(x.texte).toBe([...entier].length <= lettres ? entier : `${[...entier].slice(0, lettres - 1).join("").trimEnd()}…`);
      }
    }
  });

  it("le nom de la scène reste entier : le bandeau, la recherche et l'ordre du clavier ne changent pas", () => {
    expect(place(s, enonce(1)).nom).toBe("Herbe d'essai — pousse au bord des routes");
    expect(chercherDansLaCorolle(s, "herbe d'essai var")).toEqual([variete]);
  });
});

describe("lot X2b, 3 : ce que la page retient d'un « Mettre au centre »", () => {
  const s = scene(casPetit(), 960);
  const choisie = s.marques.find(p => p.type === "molécule")!;
  const centre = { type: "molécule", id: choisie.id };

  it("mouvement éteint : le centre visé et l'heure, sans passage ; huit secondes, ce centre-là seulement", () => {
    retenirLArrivee(centre, 1000);
    expect(arriveeVers(centre, 1000)).toEqual({ vers: centre, heure: 1000, passage: null });
    expect(passageVers(centre, 1000)).toBeNull();
    expect(arriveeVers({ type: "molécule", id: String(choisie.id) }, 1000 + 7999)).not.toBeNull();
    expect(arriveeVers(centre, 1000 + 8000)).toBeNull();
    expect(arriveeVers(centre, 999)).toBeNull();
    expect(arriveeVers({ type: "plante", id: choisie.id }, 1000)).toBeNull();
    expect(arriveeVers({ type: "molécule", id: choisie.id + 1 }, 1000)).toBeNull();
    oublierLePassage();
    expect(arriveeVers(centre, 1000)).toBeNull();
  });

  it("mouvement allumé : le passage ; une fois le dessin là, il ne reste que le centre visé", () => {
    const passage = passageDepuis(s, choisie.cle, 1000)!;
    retenirLePassage(passage);
    expect(passageVers(centre, 1500)).toBe(passage);
    expect(arriveeVers(centre, 1500)).toEqual({ vers: passage.vers, heure: 1000, passage });
    // La lecture ne l'efface pas : une fiche peut monter sa section deux fois.
    expect(passageVers(centre, 1600)).toBe(passage);
    arriveeAccueillie();
    expect(passageVers(centre, 1700)).toBeNull();
    expect(arriveeVers(centre, 1700)).toEqual({ vers: passage.vers, heure: 1000, passage: null });
    expect(arriveeVers(centre, 1000 + 8000)).toBeNull();
    oublierLePassage();
    expect(arriveeVers(centre, 1700)).toBeNull();
    arriveeAccueillie();
    expect(arriveeVers(centre, 1700)).toBeNull();
  });

  it("rien à retenir : rien n'est retenu, et ce qui l'était s'oublie", () => {
    retenirLArrivee(centre, 1000);
    retenirLePassage(null);
    expect(arriveeVers(centre, 1000)).toBeNull();
    expect(arriveeValable({ vers: centre, heure: 1000 }, centre, 1001)).toBe(true);
    expect(arriveeValable(null, centre, 1001)).toBe(false);
  });
});
