/**
 * Lot X1 : les catégories de l'explorateur, par type de centre. Une catégorie est un groupe de
 * relations : sa clé (« relation:sens:type » pour la vue, un nom pour une table hors de la vue), son
 * libellé, sa règle, la phrase qui dit son absence, l'échelle qui la teinte.
 *
 * Une plante suit la convention du lot R4 (shared/echelles.ts), sans rien y changer. Les catégories
 * vides restent montrées : « aucun terroir » dit une lacune. Une catégorie de la vue que cette liste
 * n'attend pas (« traite de » un terroir) s'ajoute quand la base en porte.
 */
import { CONVENTION } from "./echelles";
import { GROUPE_DES_ENONCES } from "./dessin/etat";
import { ECHELLES, type Echelle } from "./dessin/teintes";
import type { TypeDeCentre } from "./dessin/spec";
import type { CategoriesParCentre } from "./exploration";
import { echelleDuType } from "./objets";
import { ABSENCE_D_UN_COUPLE } from "./phrases";
import { ORDRE_DES_RELATIONS, libelleDuGroupe, type Sens } from "./relations";

export interface Categorie {
  cle: string;
  libelle: string;
  regle: string;
  absence: string;
  genre: "marques" | "liste";
  echelle: Echelle | null;
  calculee?: true;
  /** Ses marques sont des articles qui traitent de la fiche : des témoins. */
  temoins?: true;
  /** Montrée à l'administration seulement. */
  administration?: true;
  /** Montrée seulement quand l'on vient d'une fiche plante (Selection.fiche). */
  avecFiche?: true;
}

const REGLE_DE_LA_VUE = "Un lien de la base, lu dans la vue des relations ; son sigle dit d'où il vient.";
const REGLE_DES_ENONCES = "Un énoncé du projet relié à la fiche par un pont ; le sigle est celui du pont (accepté : V ; candidat : P, administration seulement).";

export function categorieDe(cle: string, libelle: string, echelle: Echelle | null, plus: Partial<Categorie> = {}): Categorie {
  return { cle, libelle, regle: REGLE_DE_LA_VUE, absence: `aucun lien « ${libelle} »`, genre: "marques", echelle, ...plus };
}

/** Une catégorie de la vue : le libellé des sections « Liens et provenance », l'échelle du type lié. */
function deLaVue(cle: string, absence: string, plus: Partial<Categorie> = {}): Categorie {
  const [relation, sens, type] = cle.split(":");
  return categorieDe(cle, libelleDuGroupe(relation, sens as Sens, type), echelleDuType(type), { absence, ...plus });
}

const rangDeLaRelation = (cle: string) => {
  const i = (ORDRE_DES_RELATIONS as readonly string[]).indexOf(cle.split(":")[0]);
  return i < 0 ? ORDRE_DES_RELATIONS.length : i;
};

const enonces = deLaVue(GROUPE_DES_ENONCES, "aucun énoncé", { regle: REGLE_DES_ENONCES });

const LIBELLES_D_UNE_PLANTE: Readonly<Record<string, string>> = {
  "issue_de:entrant:matière": "Préparations qui en sont issues",
  recettes_par_matiere: "Recettes qui emploient une de ses préparations",
  "matiere_de:sortant:plante": "Taxon dont elle est tirée",
  "matiere_de:entrant:plante": "Matières (fiches plante) qui en sont tirées",
};

/** Les noms relevés : une liste de formes, sans marque ; ils ne comptent pas dans l'empreinte. */
export const GROUPE_DES_NOMS = "noms";
const noms = categorieDe(GROUPE_DES_NOMS, "Noms relevés", null, {
  genre: "liste",
  absence: "aucun nom relevé",
  regle: "Chaque graphie telle qu'une colonne de la base la porte, avec sa source ; l'écriture est détectée d'après les lettres, la langue n'est donnée que si la colonne la dit.",
});

export const NATURES_DE_PLANTE = ["espèce", "matière", "variété", "non précisée"] as const;

const plante: Categorie[] = [
  ...CONVENTION.filter(l => l.cle === "traite_de:entrant:article" || ((ECHELLES as readonly string[]).includes(l.echelle) && l.genre !== "voile")).map((l): Categorie => {
    const temoins = l.cle === "traite_de:entrant:article";
    return {
      cle: l.cle,
      // Le mot « matière » est gardé pour une fiche plante de cette nature : une ligne de raw_materials est une préparation.
      libelle: LIBELLES_D_UNE_PLANTE[l.cle] ?? l.libelle,
      regle: l.regle,
      absence: (l.cle === "issue_de:entrant:matière" ? "aucune préparation" : l.absence) || (temoins ? "aucun article" : ""),
      genre: l.genre === "liste" ? "liste" : "marques",
      echelle: temoins ? null : (l.echelle as Echelle),
      ...(l.calculee ? { calculee: true as const } : {}),
      ...(temoins ? { temoins: true as const } : {}),
    };
  }),
  categorieDe("fiches_equivalentes", "Fiches peut-être équivalentes", null, {
    calculee: true,
    regle: "Calculé, jamais enregistré : même nom latin, synonyme déclaré ou même QID, les noms comparés sans leur auteur ; une proposition de lecture, ni fusion ni redirection.",
    absence: "aucune fiche peut-être équivalente",
  }),
  noms,
  enonces,
].sort((a, b) => rangDeLaRelation(a.cle) - rangDeLaRelation(b.cle));

const LIBELLES_PAR_NATURE: Record<(typeof NATURES_DE_PLANTE)[number], string> = {
  "espèce": "Espèces qui la contiennent",
  "matière": "Matières (fiches plante) qui la contiennent",
  "variété": "Variétés qui la contiennent",
  "non précisée": "Fiches de nature non précisée qui la contiennent",
};
const REGLE_DES_COUPLES = "Une notice reliée à un couple plante–molécule (automatique : L ; validé : V) ; les détails nomment la fiche plante du couple et son niveau.";
const molecule: Categorie[] = [
  // Une matière et l'espèce dont elle est tirée ne sont pas deux plantes : la nature sépare les comptes.
  ...NATURES_DE_PLANTE.map(nature => deLaVue(`contient:entrant:plante:${nature}`, `aucune ${nature === "non précisée" ? "fiche de nature non précisée" : nature}`, { libelle: LIBELLES_PAR_NATURE[nature] })),
  deLaVue("contient:entrant:recette", "aucune recette"),
  deLaVue("contient:entrant:tabac", "aucun tabac"),
  deLaVue("se_transforme_en:sortant:molécule", "aucune transformation"),
  deLaVue("se_transforme_en:entrant:molécule", "aucune molécule d'origine"),
  deLaVue("synergie:sortant:molécule", "aucune synergie"),
  deLaVue("interaction:sortant:molécule", "aucune interaction"),
  deLaVue("traite_de:entrant:article", "aucun article", { temoins: true }),
  categorieDe("notices_du_couple", "Notices reliées au couple", null, { avecFiche: true, regle: REGLE_DES_COUPLES, absence: ABSENCE_D_UN_COUPLE }),
  categorieDe("notices_d_un_autre_couple", "Notices reliées à un couple de cette molécule", null, { regle: REGLE_DES_COUPLES, absence: "aucune notice reliée à un couple" }),
  enonces,
  deLaVue("mentionne:entrant:rareté", "aucune mention", { administration: true }),
  categorieDe("ingredient", "Préparations qui la nomment comme ingrédient", "matière", {
    calculee: true,
    regle: "Calculé, jamais enregistré : une préparation de catégorie « molécule isolée » au même QID, ou au même nom exact.",
    absence: "aucune préparation de ce nom",
  }),
  noms,
  categorieDe("odeur_decrite", "Odeur décrite dans un catalogue importé", "corps", {
    genre: "liste",
    absence: "aucune odeur décrite",
    regle: "Des descripteurs importés, avec le jeu dont ils viennent : une liste, pas une marque ; ce n'est pas une mesure du site.",
  }),
];

const REGLE_RAPPORTE = "Les couples plante–molécule lus dans cet article (automatique : L ; validé : V) ; le nombre de couples est dans les détails.";
const article: Categorie[] = [
  categorieDe("rapporte:sortant:plante", "Plantes dont il rapporte des molécules", "matière", { regle: REGLE_RAPPORTE, absence: "aucun couple rapporté" }),
  categorieDe("rapporte:sortant:molécule", "Molécules qu'il rapporte", "moléculaire", { regle: REGLE_RAPPORTE, absence: "aucun couple rapporté" }),
  deLaVue("traite_de:sortant:plante", "aucune plante"),
  deLaVue("traite_de:sortant:molécule", "aucune molécule"),
  deLaVue("traite_de:sortant:recette", "aucune recette"),
  deLaVue("traite_de:sortant:matière", "aucune préparation", { libelle: "Préparations dont il traite" }),
  deLaVue("cite:sortant:article", "aucun article cité"),
  deLaVue("cite:entrant:article", "aucun article ne le cite"),
  deLaVue("s_appuie_sur:entrant:énoncé", "aucun énoncé", { regle: "Un énoncé qui s'appuie sur cet article, noté par l'auteur (N) ; la catégorie suit sa pastille, pas les sigles." }),
  categorieDe("axes_de_l_article", "Axes de recherche", null, {
    regle: "Un axe compte une fois, avec tous ses chemins : un lien direct (« direct »), ou un thème de la référence au même DOI (« thème »).",
    absence: "aucun axe",
  }),
  categorieDe("themes_par_doi", "Thèmes de la référence au même DOI", null, { regle: "Les thèmes sous lesquels la référence de même DOI est rangée.", absence: "aucun thème" }),
  categorieDe("autres_articles", "Autres articles qui rapportent les mêmes couples", null, {
    calculee: true,
    regle: "Calculé, jamais enregistré : les articles qui rapportent au moins un même couple plante–molécule.",
    absence: "aucun autre article",
  }),
];

const REGLE_DU_PONT = "Une fiche à laquelle un côté de l'énoncé est relié par un pont accepté (V) ; l'administration voit aussi les ponts candidats (P).";
const pont = (type: string, libelle: string, absence: string) => categorieDe(`porte_sur:sortant:${type}`, libelle, echelleDuType(type), { regle: REGLE_DU_PONT, absence });
const enonce: Categorie[] = [
  pont("plante", "Plantes sur lesquelles il porte", "aucune plante"),
  pont("molécule", "Molécules sur lesquelles il porte", "aucune molécule"),
  categorieDe("porte_sur:sortant:axe", "Axes auxquels il est relié", echelleDuType("axe"), {
    regle: "Un axe compte une fois, avec tous ses chemins : un pont vers l'axe (« direct »), ou un pont vers un thème de cet axe (« thème ») ; le sigle est celui du pont.",
    absence: "aucun axe",
  }),
  pont("thème", "Thèmes auxquels il est relié", "aucun thème"),
  pont("lieu-période", "Lieux et périodes", "aucun lieu-période"),
  deLaVue("s_appuie_sur:sortant:article", "aucun article à l'appui", {
    libelle: "Articles sur lesquels il s'appuie",
    regle: "Un article cité à l'appui de l'énoncé, noté par l'auteur (N) ; la catégorie suit sa pastille, pas les sigles.",
  }),
  deLaVue("s_appuie_sur:sortant:document", "aucun document", {
    libelle: "Documents de travail à l'appui",
    regle: "Un document des notes, à l'appui de l'énoncé : administration seulement.",
    administration: true,
  }),
  { ...noms, libelle: "Sujet et objet écrits", regle: "Le sujet et l'objet tels que l'énoncé les écrit ; l'écriture est détectée d'après les lettres, la langue n'est pas renseignée." },
  categorieDe("meme_sujet_ecrit", "Énoncés au même sujet écrit", null, { calculee: true, regle: "Calculé, jamais enregistré : le même sujet, une fois la casse et les espaces mis de côté.", absence: "aucun autre énoncé" }),
  categorieDe("meme_objet_relie", "Énoncés au même objet relié", null, { calculee: true, regle: "Calculé, jamais enregistré : l'objet relié à la même fiche.", absence: "aucun autre énoncé" }),
];

/** Un lieu-période, sans page : les énoncés dont un pont le vise, rien d'autre. */
const lieu: Categorie[] = [{ ...enonces, regle: "Un énoncé dont un pont vise ce lieu-période ; le sigle est celui du pont (accepté : V ; proposé : P, administration seulement)." }];

export const CATEGORIES: Readonly<Record<TypeDeCentre, readonly Categorie[]>> = { plante, "molécule": molecule, article, "énoncé": enonce, "lieu-période": lieu };

export const CLES_DES_CATEGORIES: CategoriesParCentre = {
  plante: plante.map(c => c.cle),
  "molécule": molecule.map(c => c.cle),
  article: article.map(c => c.cle),
  "énoncé": enonce.map(c => c.cle),
  "lieu-période": lieu.map(c => c.cle),
};
