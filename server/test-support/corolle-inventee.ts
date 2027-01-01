/**
 * Lot X2 : des spécifications inventées pour les tests de la corolle, sans base. Quatre cas, ceux du
 * brief : petit (7 catégories, 60 marques), dense (une catégorie de 400 marques : 20 % sans témoin,
 * 60 % un témoin, 20 % de 2 à 40), une seule marque, aucune marque. Rien ici ne vient de la base.
 */
import { CATEGORIES } from "../../shared/categories";
import { adresseDUnObjet } from "../../shared/objets";
import type { LigneBrute, MarqueBrute } from "../../shared/dessin/assembler";
import { assemblerRelations } from "../../shared/dessin/relations";
import type { SpecRelations, TypeDeCentre } from "../../shared/dessin/spec";
import type { Provenance } from "../../shared/provenance";

export const MOLECULES = "contient:sortant:molécule";
export const PREPARATIONS = "issue_de:entrant:matière";
export const VARIETES = "variete_de:entrant:plante";
export const ENONCES = "porte_sur:entrant:énoncé";
export const CHIMIOTYPES = "chimiotypes";
export const TERROIRS = "terroirs";
export const MARQUEURS = "marqueurs";
export const ARTICLES = "traite_de:entrant:article";
export const RECETTES_NOMMANT = "recettes_nommant";
export const PLANTES = "contient:entrant:plante";
export const DEVIENT = "se_transforme_en:sortant:molécule";
export const VIENT_DE = "se_transforme_en:entrant:molécule";

/** 61 articles, de 1950 à 2019 ; les deux derniers sans date. */
export const NOMBRE_D_ARTICLES = 61;
const idDArticle = (i: number) => 1000 + (i % NOMBRE_D_ARTICLES);
export const articlesInventes = () =>
  new Map(Array.from({ length: NOMBRE_D_ARTICLES }, (_, i) => [idDArticle(i), { annee: i >= NOMBRE_D_ARTICLES - 2 ? null : 1950 + ((i * 7) % 70), titre: `Article inventé ${i + 1}`, revue: i % 3 ? "Revue d'essai" : null }] as const));

let serie = 0;
const ligne = (provenance: Provenance, temoin: number | null, table: string): LigneBrute => ({ table, ligne: `${provenance}-${temoin ?? "x"}-${serie++}`, provenance, temoin });

/** Une marque que `temoins` articles relient à la fiche ; sans article, une ligne du sigle donné. */
export function marque(type: string, id: number, nom: string, temoins: number, sigle: Provenance = "B", table = "plant_molecules"): MarqueBrute {
  const lignes = temoins > 0 ? Array.from({ length: temoins }, (_, j) => ligne(j === 0 && sigle === "V" ? "V" : "L", idDArticle(id * 3 + j * 7), table)) : [ligne(sigle, null, table)];
  return { type, id, nom, adresse: adresseDUnObjet(type, id), details: [], dansLaVue: true, lignes };
}

function assembler(type: TypeDeCentre, nom: string, contenu: Record<string, MarqueBrute[]>, limite = 400): SpecRelations {
  serie = 0;
  return assemblerRelations({
    instantane: "2026-12-31T10:00:00.000Z",
    centre: { type, id: 7, nom, nomLatin: null, nature: type === "plante" ? "espèce" : "", adresse: adresseDUnObjet(type, 7) ?? "/" },
    groupes: CATEGORIES[type].map(c => ({ ...c, marques: contenu[c.cle] ?? [] })),
    articles: articlesInventes(),
    regles: { convention: "essai", disposition: "essai", couchesCalculees: [RECETTES_NOMMANT], plafonds: [], sansDate: [] },
    categories: [],
    limite,
    offset: 0,
    garder: () => true,
  });
}

/** Sept catégories, soixante marques ; trois articles qui traitent de la fiche, et une couche calculée, éteinte. */
export function casPetit(): SpecRelations {
  const temoins = [40, 22, 16, 15, 9, 8, 7, 5, 4, 3, 3, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0];
  const sigles: Provenance[] = ["B", "V", "H", "P", "B", "N", "H", "B"];
  return assembler("plante", "Herbe d'essai", {
    [MOLECULES]: temoins.map((k, i) => marque("molécule", i + 1, i === 3 ? "2,6-diméthyl-essai-octane" : `Corps ${i + 1}`, k, k ? (i % 2 ? "L" : "V") : sigles[i - 22])),
    [PREPARATIONS]: [1, 2, 3, 4].map(i => marque("matière", 100 + i, i === 1 ? "Herbe d'essai, huile" : i === 2 ? "Herbe d'essai var. inventée" : `Préparation ${i}`, 0, "B", "raw_materials")),
    [VARIETES]: [1, 2, 3].map(i => marque("plante", 200 + i, `Variété ${i}`, 0, "H", "plante_rattachements")),
    [ENONCES]: [1, 2, 3, 4, 5].map(i => marque("énoncé", 300 + i, `Herbe d'essai — objet inventé ${i}`, 0, i % 2 ? "V" : "N", "enonces")),
    [CHIMIOTYPES]: [1, 2, 3, 4].map(i => marque("chimiotype", 400 + i, `Chimiotype ${i}`, 0, "B", "chemotypes")),
    [TERROIRS]: [1, 2, 3, 4, 5, 6, 7, 8].map(i => marque("terroir", 500 + i, `Terroir ${i}`, i === 1 ? 2 : i === 2 ? 1 : 0, "B", "plant_terroirs")),
    [MARQUEURS]: [1, 2, 3, 4, 5, 6].map(i => marque("marqueur", 600 + i, `Marqueur ${i}`, 0, "B", "civilization_markers")),
    [ARTICLES]: [1, 2, 3].map(i => ({ ...marque("article", idDArticle(i), `Article inventé ${i + 1}`, 0, "B", "bibliography_entity_links"), lignes: [ligne("B", idDArticle(i), "bibliography_entity_links")] })),
    [RECETTES_NOMMANT]: [1, 2].map(i => marque("recette", 700 + i, `Recette ${i}`, 0, "D", "recettes")),
  });
}

/** Les témoins d'une catégorie dense : 20 % sans témoin, 60 % un témoin, 20 % de 2 à 40 (suite fixe, sans hasard). */
export const temoinsDenses = (n: number): number[] => Array.from({ length: n }, (_, i) => (i % 5 === 0 ? 0 : i % 5 === 4 ? 2 + ((i * 11) % 39) : 1));

/**
 * Une catégorie de 400 marques, et trois autres à côté d'elle. `total` au-delà de 400 : des marques de
 * plus, à un témoin ou sans témoin ; les moins attestées ne sont pas chargées.
 */
export function casDense(total = 400): SpecRelations {
  const temoins = [...temoinsDenses(400), ...Array.from({ length: Math.max(0, total - 400) }, (_, i) => (i % 3 ? 1 : 0))];
  return assembler("plante", "Herbe dense", {
    [MOLECULES]: temoins.map((k, i) => marque("molécule", i + 1, i % 17 === 0 ? `${i}-systématique-essai-${i}-ane` : `Corps ${i + 1}`, k, k ? "L" : i % 10 ? "B" : "H")),
    [PREPARATIONS]: [1, 2, 3].map(i => marque("matière", 2000 + i, `Préparation ${i}`, i === 1 ? 3 : 0, "B", "raw_materials")),
    [TERROIRS]: [1, 2, 3, 4, 5].map(i => marque("terroir", 3000 + i, `Terroir ${i}`, 0, "B", "plant_terroirs")),
    [MARQUEURS]: Array.from({ length: 40 }, (_, i) => marque("marqueur", 4000 + i, `Marqueur ${i + 1}`, i < 6 ? 6 - i : i % 3 ? 0 : 1, "B", "civilization_markers")),
  });
}

/** Un cercle saturé : `n` molécules que quatre articles relient toutes à la fiche. */
export const casSature = (n = 90): SpecRelations =>
  assembler("plante", "Herbe saturée", {
    [MOLECULES]: Array.from({ length: n }, (_, i) => marque("molécule", i + 1, `Corps ${i + 1}`, 4, "L")),
    [TERROIRS]: [1, 2, 3].map(i => marque("terroir", 3000 + i, `Terroir ${i}`, 0, "B", "plant_terroirs")),
  });

/** La clé d'un énoncé inventé, telle que le site la pose dans `nom`. */
export const cleDEnonce = (i: number) => `ENO-ESSAI-${i}`;
/**
 * Comme sur le site : une marque d'énoncé a pour `nom` la clé de l'énoncé, et sa phrase dans le détail
 * « affirmation ». Le troisième n'a pas ce détail, le quatrième l'a vide. Une molécule porte, par erreur
 * voulue, un détail du même nom : seul un énoncé se nomme par sa phrase.
 */
export function casEnonces(): SpecRelations {
  const enonce = (i: number, affirmation: string | null, temoins = 0): MarqueBrute => ({
    ...marque("énoncé", 300 + i, cleDEnonce(i), temoins, "V", "rapprochements_proposes"),
    details: [...(affirmation === null ? [] : [{ cle: "affirmation", libelle: "affirmation", valeur: affirmation }]), { cle: "statut", libelle: "statut de l'énoncé", valeur: "Canonique" }],
  });
  return assembler("plante", "Herbe d'essai", {
    [MOLECULES]: [
      { ...marque("molécule", 1, "Corps 1", 3, "L"), details: [{ cle: "affirmation", libelle: "affirmation", valeur: "Ceci n'est pas un nom" }] },
      marque("molécule", 2, "Corps 2", 0),
    ],
    // Lot X2b : une variété dont le nom commence par celui du centre, pour la pastille.
    [VARIETES]: [marque("plante", 201, "Herbe d'essai var. haute", 0, "H", "plante_rattachements")],
    [ENONCES]: [enonce(1, "Herbe d'essai — pousse au bord des routes", 2), enonce(2, "Herbe d'essai sent le foin coupé"), enonce(3, null), enonce(4, "   ")],
  });
}

/** Des catégories aux noms longs, pour la coupe des titres de marge. */
export const casTitresLongs = (): SpecRelations =>
  assembler(
    "plante",
    "Herbe aux longs titres",
    {
      [MOLECULES]: Array.from({ length: 30 }, (_, i) => marque("molécule", i + 1, `Corps ${i + 1}`, i % 4)),
      [PREPARATIONS]: Array.from({ length: 12 }, (_, i) => marque("matière", 2000 + i, `Préparation ${i + 1}`, 0, "B", "raw_materials")),
      [MARQUEURS]: Array.from({ length: 22 }, (_, i) => marque("marqueur", 4000 + i, `Marqueur ${i + 1}`, 0, "B", "civilization_markers")),
      [TERROIRS]: Array.from({ length: 16 }, (_, i) => marque("terroir", 3000 + i, `Terroir ${i + 1}`, 0, "B", "plant_terroirs")),
    },
    10
  );

/** Une seule marque. */
export const casUneMarque = (): SpecRelations => assembler("plante", "Herbe seule", { [MOLECULES]: [marque("molécule", 1, "Corps unique", 3)] });

/** Aucune marque : que des catégories vides. */
export const casVide = (): SpecRelations => assembler("plante", "Herbe sans lien", {});

/** Une molécule : des plantes, et des transformations dans les deux sens. */
export function casMolecule(): SpecRelations {
  return assembler("molécule", "Corps d'essai", {
    [PLANTES]: Array.from({ length: 20 }, (_, i) => marque("plante", i + 1, `Plante ${i + 1}`, i < 8 ? 8 - i : 0, "B")),
    [DEVIENT]: [1, 2].map(i => marque("molécule", 800 + i, `Produit ${i}`, 0, "B", "molecule_transformations")),
    [VIENT_DE]: [1].map(i => marque("molécule", 900 + i, `Précurseur ${i}`, 0, "B", "molecule_transformations")),
  });
}

export const CAS: ReadonlyArray<{ nom: string; spec: () => SpecRelations; secteurs: number; marques: number }> = [
  { nom: "petit", spec: casPetit, secteurs: 7, marques: 60 },
  { nom: "dense", spec: () => casDense(), secteurs: 4, marques: 448 },
  { nom: "une seule marque", spec: casUneMarque, secteurs: 1, marques: 1 },
  { nom: "aucune marque", spec: casVide, secteurs: 0, marques: 0 },
];

export const LARGEURS = [320, 720, 960] as const;
