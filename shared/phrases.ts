/**
 * Lot X1 : la phrase de lecture d'un lien. « sujet — relation — objet, d'après source », ou « …,
 * calculé par règle ». Une phrase sans source ni règle n'est pas rendue (null).
 *
 * Et les deux phrases que rien ne remplace : l'absence d'une ligne ne dit que l'absence d'une ligne.
 */
import type { Provenance } from "./provenance";

export const ABSENCE_D_UN_COUPLE = "aucune ligne pour ce couple dans les tables lues";
export const PHRASE_DE_LA_COMPARAISON =
  "Une relation LOTUS indexée ou un pont de nom validé ne suffit pas à établir une mesure. L'absence d'une ligne n'établit aucune absence chimique.";
export const PHRASE_DES_CATEGORIES_VIDES = "Une catégorie vide dit qu'aucune ligne n'a été lue, pas qu'il n'y a rien.";

type Verbe = { relation: string; /** L'objet lié est le sujet de la phrase. */ inverse?: true };
const sujet = (relation: string): Verbe => ({ relation });
const inverse = (relation: string): Verbe => ({ relation, inverse: true });

/** Les relations de la vue, dans leur sens. */
const DE_LA_VUE: Readonly<Record<string, string>> = {
  contient: "contient",
  issue_de: "est issue de",
  matiere_de: "est une matière tirée de",
  variete_de: "est une variété de",
  se_transforme_en: "se transforme en",
  synergie: "est en synergie avec",
  interaction: "interagit avec",
  traite_de: "traite de",
  cite: "cite",
  situe_dans: "est situé dans",
  porte_sur: "porte sur",
  s_appuie_sur: "s'appuie sur",
  analyse: "analyse",
  mentionne: "mentionne",
};

/** Les catégories hors de la vue. */
const HORS_DE_LA_VUE: Readonly<Record<string, Verbe>> = {
  genes_terpenes: sujet("porte le gène relevé"),
  chimiotypes: sujet("a pour chimiotype"),
  variations_saisonnieres: sujet("a une récolte décrite en"),
  recettes_par_matiere: inverse("emploie une préparation issue de"),
  parfums: inverse("emploie"),
  recettes_cigarillos: inverse("a pour ingrédient"),
  parcours: inverse("montre"),
  echantillons: inverse("est un échantillon de"),
  recettes_nommant: inverse("nomme dans son texte"),
  experiences: inverse("porte sur"),
  descripteurs: sujet("est décrite par"),
  terroirs: sujet("est rattachée au terroir"),
  zones: sujet("est rattachée à la zone"),
  marqueurs: sujet("a un usage relevé pour"),
  fils_narratifs: inverse("met en récit"),
  pays_gbif: sujet("a une occurrence relevée en"),
  traditions_nommant: inverse("nomme dans son texte"),
  "rapporte:sortant:plante": sujet("rapporte des molécules de"),
  "rapporte:sortant:molécule": sujet("rapporte la présence de"),
  axes_de_l_article: sujet("est rangé sous"),
  autres_articles: sujet("rapporte un même couple que"),
  notices_du_couple: inverse("rapporte le couple"),
  notices_d_un_autre_couple: inverse("rapporte le couple"),
  "porte_sur:sortant:axe": sujet("est relié à l'axe"),
  themes_par_doi: sujet("est rangé, par la référence au même DOI, sous le thème"),
  fiches_equivalentes: sujet("désigne peut-être la même plante que"),
  ingredient: sujet("est peut-être la molécule de la préparation"),
  noms: sujet("porte le nom"),
  meme_sujet_ecrit: sujet("a le même sujet écrit que"),
  meme_objet_relie: sujet("a le même objet relié que"),
};

/** Comment une catégorie se dit ; undefined si elle n'a pas de verbe (un test veille). */
export function verbeDeLaCategorie(cle: string): Verbe | undefined {
  if (HORS_DE_LA_VUE[cle]) return HORS_DE_LA_VUE[cle];
  const [relation, sens] = cle.split(":");
  const texte = DE_LA_VUE[relation];
  return texte ? { relation: texte, ...(sens === "entrant" ? { inverse: true as const } : {}) } : undefined;
}

/** Trois sources au plus dans une phrase ; les autres sont comptées. */
const SOURCES_DE_LA_PHRASE = 3;

export interface EntreeDeLaPhrase {
  sujet: string;
  relation: string;
  objet: string;
  /** Ce que disent ses lignes, avec leur sigle. */
  sources?: Array<{ sigle: Provenance; texte: string }>;
  /** La règle d'un lien calculé. */
  regle?: string;
}

export function phraseDeLecture(e: EntreeDeLaPhrase): string | null {
  const debut = `${e.sujet} — ${e.relation} — ${e.objet}`;
  const regle = e.regle?.replace(/^Calculé, jamais enregistré : /, "").replace(/\.\s*$/, "").trim();
  if (regle) return `${debut}, calculé par la règle « ${regle} » (D, non établi)`;
  const sources = (e.sources ?? []).filter(s => s.texte.trim());
  if (!sources.length) return null;
  const dites = sources.slice(0, SOURCES_DE_LA_PHRASE).map(s => `${s.texte} (${s.sigle}${s.sigle === "P" ? ", non établi" : ""})`);
  const autres = sources.length - dites.length;
  return `${debut}, d'après ${dites.join(" ; ")}${autres ? ` ; et ${autres} autre${autres > 1 ? "s" : ""} source${autres > 1 ? "s" : ""}` : ""}`;
}
