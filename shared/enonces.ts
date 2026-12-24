/**
 * Lot R1, partie 2 : la carte d'un énoncé des notes de Ted (administration seulement).
 *
 * Ce module est lu par le serveur (sourcesTed.enonces.carte) et par le client (CarteEnonce) :
 * les champs de la carte, dans l'ordre où elle les montre ; la normalisation du sujet écrit
 * (pour les voisins « même sujet ») ; le sigle d'un pont ; l'adresse d'une cible ; la
 * comparaison champ à champ de deux cartes, faite côté client.
 */
import type { Provenance } from "./provenance";

/** Au plus tant de voisins par sorte (même sujet écrit, même objet relié). */
export const VOISINS_MAX = 20;
/** Une affirmation, dans une liste, est coupée à tant de caractères. */
export const AFFIRMATION_MAX = 300;

/** Minuscules, espaces réduits à un seul, bords retirés : rien d'autre (les accents restent). */
export function normaliserSujet(sujet: string | null | undefined): string {
  return (sujet ?? "").toLocaleLowerCase("fr").replace(/\s+/g, " ").trim();
}

/** snake_case → camelCase : le nom d'une colonne d'enonces devient celui d'un champ de la carte. */
export function enCamel(colonne: string): string {
  return colonne.replace(/_([a-z0-9])/g, (_m, l: string) => l.toUpperCase());
}

export function couperAffirmation(texte: string | null | undefined, max = AFFIRMATION_MAX): string | null {
  if (texte === null || texte === undefined) return null;
  const t = String(texte);
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/** Le sigle d'un pont (rapprochement d'un énoncé vers une fiche) : V accepté, P proposé, rien si rejeté. */
export function siglePont(statut: string | null | undefined): Extract<Provenance, "V" | "P"> | null {
  if (statut === "Acceptée") return "V";
  if (statut === "Candidate") return "P";
  return null;
}

/** L'adresse d'une cible de rapprochement, quand elle en a une sur le site. */
export function adresseDeCible(cibleType: string | null | undefined, cibleId: number | null | undefined): string | null {
  if (cibleId === null || cibleId === undefined || !Number.isFinite(Number(cibleId))) return null;
  switch (cibleType) {
    case "Taxon":
      return `/plantes/${cibleId}`;
    case "Molécule":
      return `/molecules/${cibleId}`;
    case "Entrée":
      return `/articles/${cibleId}`;
    default:
      return null;
  }
}

/** Le type de la vue relations qui correspond à un type de cible (sujet_type, objet_type, cible_type). */
export function typeDeLaVuePourCible(cibleType: string | null | undefined): "plante" | "molécule" | "lieu-période" | "article" | null {
  switch (cibleType) {
    case "Taxon":
      return "plante";
    case "Molécule":
      return "molécule";
    case "Lieu-période":
      return "lieu-période";
    case "Entrée":
      return "article";
    default:
      return null;
  }
}

/** Les champs de la carte, dans l'ordre où elle les montre et où la comparaison les range. */
export const CHAMPS_DE_LA_CARTE = [
  { champ: "assertion", libelle: "Affirmation" },
  { champ: "sujet", libelle: "Sujet" },
  { champ: "predicat", libelle: "Prédicat" },
  { champ: "objet", libelle: "Objet" },
  { champ: "statut", libelle: "Statut" },
  { champ: "niveauPreuve", libelle: "Niveau de preuve" },
  { champ: "confiance", libelle: "Confiance" },
  { champ: "dateVerification", libelle: "Date de vérification" },
  { champ: "justification", libelle: "Justification" },
  { champ: "conditions", libelle: "Conditions" },
  { champ: "mecanisme", libelle: "Mécanisme" },
  { champ: "typeTransformation", libelle: "Type de transformation" },
  { champ: "entreeAvantTransformation", libelle: "Entrée avant" },
  { champ: "entreeApresTransformation", libelle: "Entrée après" },
  { champ: "produitsEmissions", libelle: "Produits et émissions" },
  { champ: "effetOlfactif", libelle: "Effet olfactif" },
  { champ: "echelle", libelle: "Échelle" },
  { champ: "reversibilite", libelle: "Réversibilité" },
  { champ: "processusCentral", libelle: "Processus central" },
  { champ: "etiquettes", libelle: "Étiquettes" },
  { champ: "methode", libelle: "Méthode" },
  { champ: "sourcesTexte", libelle: "Sources (texte)" },
  { champ: "extrait", libelle: "Extrait" },
] as const;

export type ChampDeLaCarte = (typeof CHAMPS_DE_LA_CARTE)[number]["champ"];

/** La valeur d'un champ, en texte : une liste jointe, une valeur vide devient null. */
export function texteDuChamp(valeur: unknown): string | null {
  if (valeur === null || valeur === undefined) return null;
  if (Array.isArray(valeur)) {
    const t = valeur.map(v => String(v).trim()).filter(Boolean).join(", ");
    return t || null;
  }
  if (valeur instanceof Date) return Number.isNaN(valeur.getTime()) ? null : valeur.toISOString().slice(0, 10);
  const t = String(valeur).trim();
  return t ? t : null;
}

export interface LigneDeComparaison {
  champ: ChampDeLaCarte;
  libelle: string;
  a: string | null;
  b: string | null;
  differe: boolean;
  /** « ≠ » quand les deux valeurs diffèrent : le signe se lit, la couleur ne suffit pas. */
  signe: "=" | "≠";
}

/** Deux énoncés, champ à champ : une ligne par champ de la carte. */
export function comparerCartes(a: Record<string, unknown>, b: Record<string, unknown>): LigneDeComparaison[] {
  return CHAMPS_DE_LA_CARTE.map(({ champ, libelle }) => {
    const va = texteDuChamp(a[champ]);
    const vb = texteDuChamp(b[champ]);
    const differe = va !== vb;
    return { champ, libelle, a: va, b: vb, differe, signe: differe ? "≠" : "=" };
  });
}

/* ---- Ce que rend sourcesTed.enonces.carte ---- */

export interface FicheLieeALEnonce {
  type: string;
  id: number;
  nom: string | null;
  adresse: string | null;
}

export interface VoisinDEnonce {
  id: number;
  cle: string;
  statut: string;
  echelle: string | null;
  affirmation: string;
}

export interface CarteDEnonce {
  enonce: Record<string, unknown> & { id: number; cle: string; assertion: string; statut: string };
  sujetLie: FicheLieeALEnonce | null;
  objetLie: FicheLieeALEnonce | null;
  articles: Array<{ id: number; titre: string; annee: number | null; adresse: string; masquee: boolean }>;
  documents: Array<{ id: number; titre: string; type: string | null; statut: string; adresse: string }>;
  ponts: Array<{
    id: number;
    champ: string;
    cibleType: string;
    cibleId: number | null;
    cibleLibelle: string | null;
    methode: string;
    statut: string;
    sigle: "V" | "P" | null;
    adresse: string | null;
  }>;
  voisins: {
    /** Toujours D : des voisins calculés, jamais enregistrés. */
    provenance: "D";
    memeSujet: { total: number; enonces: VoisinDEnonce[] };
    memeObjet: { total: number; enonces: VoisinDEnonce[] };
  };
}
