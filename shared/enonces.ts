/**
 * Lot R1, partie 2 : la carte d'un énoncé des notes de Ted.
 *
 * Ce module est lu par le serveur (sourcesTed.enonces.carte, enonces.carte) et par le client
 * (CarteEnonce) : les champs de la carte, dans l'ordre où elle les montre ; la normalisation du
 * sujet écrit (pour les voisins « même sujet ») ; le sigle d'un pont ; l'adresse d'une cible ; la
 * comparaison champ à champ de deux cartes, faite côté client.
 *
 * Lot S1 (décision de Ted, 24.12) : la règle de publication, ce qui ne sort jamais d'un énoncé
 * public, la clé courte, et les formes que rendent les lectures publiques (enonces.*).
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
    case "Article":
      return `/articles/${cibleId}`;
    default:
      return null;
  }
}

/** Le type de la vue relations qui correspond à un type de cible (sujet_type, objet_type, cible_type). */
export function typeDeLaVuePourCible(cibleType: string | null | undefined): "plante" | "molécule" | "lieu-période" | "article" | "axe" | "thème" | null {
  switch (cibleType) {
    case "Taxon":
      return "plante";
    case "Molécule":
      return "molécule";
    case "Lieu-période":
      return "lieu-période";
    case "Entrée":
    case "Article":
      return "article";
    case "Axe":
      return "axe";
    case "Thème":
      return "thème";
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
  { champ: "natureDuLien", libelle: "Nature du lien" },
  { champ: "portee", libelle: "Portée" },
  { champ: "statut", libelle: "Statut" },
  { champ: "niveauPreuve", libelle: "Niveau de preuve" },
  { champ: "confiance", libelle: "Confiance" },
  { champ: "referenceVerifiee", libelle: "Référence vérifiée" },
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

/**
 * Lot I1 : la nature du lien, telle que la base de Ted l'écrit. Une autre valeur est gardée telle
 * quelle, et signalée dans l'aperçu de l'import. « co-mention » s'affiche, rien de plus.
 */
export const NATURES_DU_LIEN = ["attesté", "déduit", "co-mention", "calculé", "proposé"] as const;

/* ---- Lot S1 : ce qui est public ---- */

/** Les colonnes d'enonces qu'aucune réponse publique ne rend (la clé entière, elle, y devient la clé courte). */
export const CHAMPS_JAMAIS_PUBLICS = ["cle", "sources_texte", "import_id", "sujet_sur_le_site", "objet_sur_le_site", "publie_par"] as const;

type EtatDePublication = { publique: boolean | number; publiePar: number | null | undefined };

/** Masqué par une personne, ou par un paquet qu'elle a appliqué (lot I1) : la règle n'y touche plus, un changement de statut non plus. */
export function estMasqueALaMain({ publique, publiePar }: EtatDePublication): boolean {
  return !publique && publiePar !== null && publiePar !== undefined;
}

/** La règle de Ted (24.12) : tout énoncé est publié, sauf les rejetés et ceux masqués à la main. */
export function estPublieParLaRegle(e: EtatDePublication & { statut: string }): boolean {
  return e.statut !== "Rejetée" && !e.publique && !estMasqueALaMain(e);
}

/** « corpus#T12 » → « T12 » : la partie de la clé montrée au public. */
export function cleCourte(cle: string): string {
  return cle.slice(cle.lastIndexOf("#") + 1) || cle;
}

/** Une adresse de l'espace de notes de Ted, à retirer d'un texte public. */
const LIEN_DES_NOTES = /(?:https?:\/\/)?(?:[\w-]+\.)*notion\.(?:so|site|com)(?:\/[^\s)\]>"']*)?/gi;

export function sansLienDesNotes<T extends string | null | undefined>(texte: T): T {
  return (typeof texte === "string" ? texte.replace(LIEN_DES_NOTES, "[lien retiré]") : texte) as T;
}

/** L'adresse d'un axe de recherche, par son code. */
export function adresseDeLAxe(code: string): string {
  return `/axes-recherche/${encodeURIComponent(code)}`;
}

/** Lignes par page : 50 par défaut, 200 au plus. */
export const ENONCES_PAR_PAGE = 50;
export const ENONCES_PAR_PAGE_MAX = 200;

export interface AxeDEnonce {
  id: number;
  code: string;
  nom: string;
  adresse: string;
  /** Vrai si l'énoncé est relié à l'axe lui-même ; faux s'il l'est seulement par un thème. */
  direct: boolean;
}

export interface ThemeDEnonce {
  id: number;
  code: string;
  nom: string;
  /** L'axe qui porte ce thème (theme_axe), s'il en a un. */
  axeId: number | null;
}

/** Une cible reliée par un pont accepté. Un lieu-période ne donne que son nom. */
export interface CibleDEnonce {
  champ: string;
  type: "plante" | "molécule" | "lieu-période";
  id: number | null;
  nom: string;
  adresse: string | null;
}

/** Un énoncé dans une liste publique. */
export interface LigneDEnonce {
  id: number;
  cleCourte: string;
  assertion: string;
  sujet: string | null;
  predicat: string | null;
  objet: string | null;
  typeRelation: string | null;
  statut: string;
  echelle: string | null;
  niveauPreuve: string | null;
  confiance: string | null;
  /** Lot I1 ; portée et référence, coupées à AFFIRMATION_MAX, sans lien vers l'espace de notes. */
  natureDuLien: string | null;
  portee: string | null;
  referenceVerifiee: string | null;
  cibles: CibleDEnonce[];
  axes: AxeDEnonce[];
  themes: ThemeDEnonce[];
  /** Les notices publiques sur lesquelles il s'appuie. */
  notices: number;
}

export interface PageDEnonces<L extends LigneDEnonce = LigneDEnonce> {
  lignes: L[];
  total: number;
  decalage: number;
  suivant: number | null;
}

/** Une valeur de filtre et son nombre d'énoncés ; null : non renseignée. */
export interface CompteDeValeur {
  valeur: string | null;
  n: number;
}

export interface FiltresDesEnonces {
  statuts: CompteDeValeur[];
  echelles: CompteDeValeur[];
  typesRelation: CompteDeValeur[];
  axes: Array<{ id: number; code: string; nom: string; themes: Array<{ id: number; nom: string }> }>;
}

/**
 * Une ligne d'enonces.parObjet. via : pour un axe, le thème par lequel l'énoncé y mène (null : relié
 * directement) ; articles : les notices publiques que `notices` compte (témoins du portrait).
 */
export type LigneDEnonceDUnObjet = LigneDEnonce & {
  via: { id: number; nom: string } | null;
  articles: Array<{ id: number; titre: string; annee: number | null }>;
};

/** Les objets d'enonces.parObjet. */
export const OBJETS_DES_ENONCES = ["plante", "molecule", "article", "axe", "theme"] as const;
export type ObjetDesEnonces = (typeof OBJETS_DES_ENONCES)[number];

/** Le filtre « sans échelle ». */
export const ECHELLE_AUCUNE = "aucune";

/* ---- Ce que rendent sourcesTed.enonces.carte et enonces.carte ---- */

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

/** Ce qu'est la fiche visée par un pont, lu sur la fiche (lot X1) ; null : non renseigné. */
export interface FicheVisee {
  type: string;
  /** plants.nature. */
  nature: string | null;
  /** plants.material_type. */
  typeDeMatiere: string | null;
}

/** La décision prise sur un pont, en un mot. */
export const decisionDuPont = (statut: string): string => ({ Acceptée: "acceptée", Candidate: "proposée", Rejetée: "rejetée" })[statut] ?? statut;

export interface CarteDEnonce {
  enonce: Record<string, unknown> & { id: number; cle: string; assertion: string; statut: string };
  sujetLie: FicheLieeALEnonce | null;
  objetLie: FicheLieeALEnonce | null;
  articles: Array<{ id: number; titre: string; annee: number | null; doi?: string | null; adresse: string; masquee: boolean }>;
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
    fiche?: FicheVisee | null;
  }>;
  voisins: {
    /** Toujours D : des voisins calculés, jamais enregistrés. */
    provenance: "D";
    memeSujet: { total: number; enonces: VoisinDEnonce[] };
    memeObjet: { total: number; enonces: VoisinDEnonce[] };
  };
  /** Lot S1, carte publique : ses axes et ses thèmes (dans la carte de l'administration, ses ponts les disent). */
  axes?: AxeDEnonce[];
  themes?: ThemeDEnonce[];
}
