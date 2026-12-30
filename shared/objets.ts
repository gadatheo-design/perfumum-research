/**
 * Lot X1 : les types d'objet du site, déclarés en un seul endroit. Pour chacun : ses noms, sa nature
 * (une fiche publique, une table réservée, ou aucune page à lui), l'échelle qui le teinte par défaut
 * (null : le neutre du thème) et le type de fiche où son adresse mène.
 *
 * La clé est celle que rendent déjà la vue relations, le portrait et les énoncés : `matière` y
 * désigne une ligne de `raw_materials` (« préparation ») ; une plante de nature « matière » est
 * une fiche plante (« matière (fiche plante) »). libelleDUnObjet() tient la distinction.
 */
import type { Echelle } from "./dessin/teintes";
import { adresseDe } from "./relations";
import { adresseDeLAxe } from "./enonces";

export type NatureDObjet = "fiche publique" | "réservée" | "sans page";

export interface TypeDObjetDuSite {
  cle: string;
  singulier: string;
  pluriel: string;
  nature: NatureDObjet;
  echelle: Echelle | null;
}

const type = (cle: string, singulier: string, pluriel: string, nature: NatureDObjet, echelle: Echelle | null): TypeDObjetDuSite => ({ cle, singulier, pluriel, nature, echelle });

export const OBJETS: Readonly<Record<string, TypeDObjetDuSite>> = Object.fromEntries(
  [
    // Les quatre centres de l'explorateur.
    type("plante", "plante", "plantes", "fiche publique", "matière"),
    type("molécule", "molécule", "molécules", "fiche publique", "moléculaire"),
    type("article", "article", "articles", "fiche publique", null),
    type("énoncé", "énoncé", "énoncés", "fiche publique", null),
    // Lot X1, parcours 3 : un mot du corpus (/mots/<clé>). Ce n'est pas un centre, et ce n'est pas une plante.
    type("mot", "mot", "mots", "fiche publique", null),
    // Les objets rencontrés.
    type("matière", "préparation", "préparations", "fiche publique", "matière"),
    type("recette", "recette", "recettes", "fiche publique", "objet"),
    type("tabac", "tabac", "tabacs", "fiche publique", "objet"),
    type("recette de cigarillo", "recette de cigarillo", "recettes de cigarillos", "fiche publique", "objet"),
    type("parcours", "parcours", "parcours", "fiche publique", "objet"),
    type("terroir", "terroir", "terroirs", "fiche publique", "espace"),
    type("tradition", "tradition", "traditions", "fiche publique", "espace"),
    type("fil narratif", "fil narratif", "fils narratifs", "fiche publique", "espace"),
    type("axe", "axe de recherche", "axes de recherche", "fiche publique", null),
    type("thème", "thème", "thèmes", "sans page", null),
    type("parfum", "parfum", "parfums", "sans page", "objet"),
    type("échantillon", "échantillon", "échantillons", "sans page", "objet"),
    type("accord", "accord", "accords", "sans page", "objet"),
    type("gène", "gène", "gènes", "sans page", "moléculaire"),
    type("chimiotype", "chimiotype", "chimiotypes", "sans page", "matière"),
    type("saison", "saison", "saisons", "sans page", "matière"),
    type("variété", "variété", "variétés", "sans page", "matière"),
    type("expérience", "expérience olfactive", "expériences olfactives", "sans page", "corps"),
    type("descripteur", "descripteur", "descripteurs", "sans page", "corps"),
    type("zone", "zone géographique", "zones géographiques", "sans page", "espace"),
    type("marqueur", "marqueur de civilisation", "marqueurs de civilisation", "sans page", "espace"),
    type("pays", "pays", "pays", "sans page", "espace"),
    type("région", "région", "régions", "sans page", "espace"),
    type("civilisation", "civilisation", "civilisations", "sans page", "espace"),
    // Les notes de travail : administration, sauf le nom d'un lieu-période sur un énoncé public.
    type("lieu-période", "lieu-période", "lieux-périodes", "réservée", "espace"),
    type("document", "document de travail", "documents de travail", "réservée", null),
    type("rareté", "fiche RAR", "fiches RAR", "réservée", "matière"),
  ].map(t => [t.cle, t])
);

export const objetDuSite = (cle: string): TypeDObjetDuSite | undefined => OBJETS[cle];
export const echelleDuType = (cle: string): Echelle | null => OBJETS[cle]?.echelle ?? null;

/** Le nom d'un type, au singulier ou au pluriel ; `nature` : celle de la plante (plants.nature). */
export function libelleDUnObjet(cle: string, nombre = 1, nature?: string | null): string {
  if (cle === "plante" && nature === "matière") return nombre > 1 ? "matières (fiches plante)" : "matière (fiche plante)";
  const t = OBJETS[cle];
  return t ? (nombre > 1 ? t.pluriel : t.singulier) : cle;
}

/** Le niveau d'une fiche plante, d'après plants.nature seulement : « espèce », « matière », « variété ». */
export const niveauDUnePlante = (nature: string | null | undefined): string => nature?.trim() || "fiche plante (nature non précisée)";

/**
 * L'adresse d'un objet, ou null s'il n'a pas de page. `cle` : le slug d'un fil narratif ou d'une
 * recette de cigarillo, le code d'un parcours ou d'un axe, la clé d'un mot, sinon l'identifiant.
 */
export function adresseDUnObjet(type: string, cle: number | string): string | null {
  if (type === "axe") return cle === "" ? null : adresseDeLAxe(String(cle));
  return adresseDe(type, cle);
}

/** Où « ouvrir » mène : la page de l'objet ; un lieu-période, qui n'en a pas, ouvre l'explorateur. */
export function adresseOuvrable(type: string, cle: number | string): string | null {
  if (type === "lieu-période") return typeof cle === "number" ? `/explorer?centre=lieu-période:${cle}` : null;
  return adresseDUnObjet(type, cle);
}
