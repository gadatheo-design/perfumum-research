/**
 * Lot L2 : lecture du paquet « perfumum-lot-notion/1 » préparé par Cowork à
 * partir de l'export Notion de Ted.
 *
 * Le paquet est lu avec indulgence : une liste écrite en texte se découpe, un
 * nombre devient du texte, une clé inconnue est ignorée (et signalée). Ce qui
 * empêche l'import (JSON illisible, autre format, clés en double) est une
 * erreur ; le reste est un avertissement, montré dans l'aperçu.
 */
import { createHash } from "node:crypto";
import { z } from "zod";

export const FORMAT_PAQUET = "perfumum-lot-notion/1";

export const STATUTS_ENONCE = ["Candidate", "Canonique", "À vérifier", "Rejetée"] as const;
export const NIVEAUX_PREUVE = ["Primaire", "Secondaire", "Tertiaire"] as const;
export const CONFIANCES = ["Haute", "Moyenne", "Basse"] as const;

export function empreinteDuTexte(texte: string): string {
  return createHash("sha256").update(texte, "utf8").digest("hex");
}

/** Minuscules, sans accents, ponctuation remplacée par une espace. */
export function normaliserTitre(valeur: unknown): string {
  return String(valeur ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** DOI sans préfixe (https://doi.org/, doi:), en minuscules ; null si ce n'en est pas un. */
export function normaliserDoi(valeur: unknown): string | null {
  if (valeur == null) return null;
  const doi = String(valeur)
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "")
    .trim()
    .toLowerCase();
  return /^10\.\d{4,9}\/\S+$/.test(doi) ? doi : null;
}

const MOIS_VALIDE = (a: number, m: number, j: number) => {
  const d = new Date(Date.UTC(a, m - 1, j));
  return d.getUTCFullYear() === a && d.getUTCMonth() === m - 1 && d.getUTCDate() === j;
};

/** Une date lisible devient AAAA-MM-JJ ; sinon le texte est gardé à part. */
export function lireDate(valeur: unknown): { date: string | null; texte: string | null } {
  if (valeur == null || String(valeur).trim() === "") return { date: null, texte: null };
  const texte = String(valeur).trim();
  let m = texte.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/);
  if (m && MOIS_VALIDE(+m[1], +m[2], +m[3])) return { date: `${m[1]}-${m[2]}-${m[3]}`, texte: null };
  m = texte.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m && MOIS_VALIDE(+m[3], +m[2], +m[1])) {
    return { date: `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`, texte: null };
  }
  return { date: null, texte: texte.slice(0, 100) };
}

/** Une année écrite en chiffres (négative avant notre ère) ; sinon null. */
export function lireAnnee(valeur: unknown): number | null {
  if (valeur == null) return null;
  const texte = String(valeur).trim();
  return /^-?\d{1,4}$/.test(texte) ? Number(texte) : null;
}

/** « lat, lon » ou « lat lon », en degrés décimaux ; null sinon. */
export function lireCoordonnees(valeur: unknown): { latitude: number; longitude: number } | null {
  if (valeur == null) return null;
  const m = String(valeur).trim().match(/^(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const latitude = Number(m[1]);
  const longitude = Number(m[2]);
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

// ── Schéma du paquet ─────────────────────────────────────────────────────────

const scalaire = z.union([z.string(), z.number(), z.boolean()]);

/** Texte facultatif : nombre ou booléen convertis, chaîne vide → null. */
const texte = z
  .union([scalaire, z.array(scalaire), z.null()])
  .optional()
  .transform(v => {
    if (v == null) return null;
    const t = Array.isArray(v) ? v.map(String).join("; ") : String(v);
    return t.trim() === "" ? null : t;
  });

/** Liste de textes : une chaîne se découpe aux virgules, points-virgules, retours. */
const liste = z
  .union([z.array(z.union([scalaire, z.null()])), scalaire, z.null()])
  .optional()
  .transform(v => {
    if (v == null) return [] as string[];
    const brute = Array.isArray(v) ? v : String(v).split(/[,;\n]/);
    return brute.filter(x => x != null).map(x => String(x).trim()).filter(Boolean);
  });

const entier = z
  .union([z.number(), z.string(), z.null()])
  .optional()
  .transform(v => {
    if (v == null || v === "") return null;
    const n = Number(v);
    return Number.isInteger(n) ? n : null;
  });

/** N'importe quelle valeur JSON, gardée telle quelle (null si absente). */
const brut = z.unknown().transform(v => (v === undefined ? null : v));

const entreeSchema = z.object({
  cle: z.union([z.string(), z.number()]).transform(String),
  doi: texte,
  titre: texte,
  auteurs: texte,
  annee: entier,
  type: texte,
  url: texte,
  origine: texte,
  titre_openalex: texte,
  annee_openalex: entier,
  statut_doi: texte,
  a_regarder: texte,
  id_sur_le_site: texte,
});

const documentSchema = z.object({
  notion_id: z.union([z.string(), z.number()]).transform(String),
  titre: texte,
  type: texte,
  nature: texte,
  ligne_de_la_base: texte,
  rubrique: texte,
  pourquoi: texte,
  indices_origine: brut,
  entrees: liste,
  texte_markdown: texte,
});

const enonceSchema = z.object({
  cle: z.union([z.string(), z.number()]).transform(String),
  assertion: texte,
  sujet: texte,
  predicat: texte,
  objet: texte,
  type_de_relation: texte,
  statut: texte,
  niveau_de_preuve: texte,
  confiance: texte,
  justification: texte,
  conditions: texte,
  mecanisme: texte,
  type_de_transformation: texte,
  entree_avant_transformation: texte,
  entree_apres_transformation: texte,
  produits_emissions: texte,
  effet_olfactif: texte,
  echelle: texte,
  reversibilite: texte,
  processus_central: texte,
  etiquettes: liste,
  sources_texte: texte,
  date_de_verification: texte,
  documents_sources: liste,
  entrees: liste,
  sujet_sur_le_site: texte,
  objet_sur_le_site: texte,
});

const termeSchema = z
  .object({
    Titre: texte,
    Type: texte,
    Statut: texte,
    Axes: liste,
    Contextes: liste,
    "Molécules": liste,
    "Résumé (SEO)": texte,
  })
  .transform(t => ({
    titre: t.Titre,
    type: t.Type,
    statut: t.Statut,
    axes: t.Axes,
    contextes: t.Contextes,
    molecules: t["Molécules"],
    resume: t["Résumé (SEO)"],
  }));

const lieuSchema = z
  .object({
    Nom: texte,
    Type: texte,
    "Coordonnées": texte,
    "Début": texte,
    Fin: texte,
    "Échelle": texte,
    Tags: liste,
    "Résumé": texte,
  })
  .transform(l => ({
    nom: l.Nom,
    type: l.Type,
    coordonnees: l["Coordonnées"],
    debut: l["Début"],
    fin: l.Fin,
    echelle: l["Échelle"],
    etiquettes: l.Tags,
    resume: l["Résumé"],
  }));

const paquetSchema = z.object({
  format: z.string(),
  cree_le: texte,
  origine: texte,
  entrees: z.array(entreeSchema).default([]),
  documents: z.array(documentSchema).default([]),
  enonces: z.array(enonceSchema).default([]),
  termes: z.array(termeSchema).default([]),
  lieux_periodes: z.array(lieuSchema).default([]),
});

export type Paquet = z.infer<typeof paquetSchema>;
export type EntreePaquet = Paquet["entrees"][number];
export type DocumentPaquet = Paquet["documents"][number];
export type EnoncePaquet = Paquet["enonces"][number];
export type TermePaquet = Paquet["termes"][number];
export type LieuPaquet = Paquet["lieux_periodes"][number];

const CLES_CONNUES: Record<string, string[]> = {
  racine: ["format", "cree_le", "origine", "entrees", "documents", "enonces", "termes", "lieux_periodes"],
  entrees: Object.keys(entreeSchema.shape),
  documents: Object.keys(documentSchema.shape),
  enonces: Object.keys(enonceSchema.shape),
  termes: ["Titre", "Type", "Statut", "Axes", "Contextes", "Molécules", "Résumé (SEO)"],
  lieux_periodes: ["Nom", "Type", "Coordonnées", "Début", "Fin", "Échelle", "Tags", "Résumé"],
};

function clesInconnues(brut: Record<string, unknown>): string[] {
  const avertissements: string[] = [];
  const inconnues = (objet: unknown, connues: string[]) =>
    objet && typeof objet === "object" ? Object.keys(objet).filter(k => !connues.includes(k)) : [];
  const racine = inconnues(brut, CLES_CONNUES.racine);
  if (racine.length) avertissements.push(`clés ignorées à la racine : ${racine.join(", ")}`);
  for (const liste of ["entrees", "documents", "enonces", "termes", "lieux_periodes"]) {
    const valeurs = Array.isArray(brut[liste]) ? (brut[liste] as unknown[]) : [];
    const ignorees = new Set(valeurs.flatMap(v => inconnues(v, CLES_CONNUES[liste])));
    if (ignorees.size) avertissements.push(`${liste} : clés ignorées : ${[...ignorees].join(", ")}`);
  }
  return avertissements;
}

function doublons(valeurs: string[]): string[] {
  const vus = new Set<string>();
  const doubles = new Set<string>();
  for (const v of valeurs) (vus.has(v) ? doubles : vus).add(v);
  return [...doubles];
}

export type LecturePaquet = { paquet: Paquet | null; erreurs: string[]; avertissements: string[] };

export function lirePaquet(texteJson: string): LecturePaquet {
  let brut: unknown;
  try {
    brut = JSON.parse(texteJson);
  } catch (error) {
    return { paquet: null, erreurs: [`JSON illisible : ${(error as Error).message}`], avertissements: [] };
  }
  if (!brut || typeof brut !== "object" || Array.isArray(brut)) {
    return { paquet: null, erreurs: ["le paquet doit être un objet JSON"], avertissements: [] };
  }
  const format = (brut as Record<string, unknown>).format;
  if (format !== FORMAT_PAQUET) {
    return { paquet: null, erreurs: [`format « ${String(format)} » : attendu « ${FORMAT_PAQUET} »`], avertissements: [] };
  }
  const lu = paquetSchema.safeParse(brut);
  if (!lu.success) {
    const erreurs = lu.error.issues.slice(0, 20).map(i => `${i.path.join(".")} : ${i.message}`);
    return { paquet: null, erreurs, avertissements: [] };
  }
  const paquet = lu.data;
  const erreurs: string[] = [];
  for (const cle of doublons(paquet.entrees.map(e => e.cle))) erreurs.push(`entrees : la clé « ${cle} » est en double`);
  for (const id of doublons(paquet.documents.map(d => d.notion_id))) erreurs.push(`documents : le notion_id « ${id} » est en double`);
  for (const cle of doublons(paquet.enonces.map(e => e.cle))) erreurs.push(`enonces : la clé « ${cle} » est en double`);
  for (const t of doublons(paquet.termes.map(t => normaliserTitre(t.titre)).filter(Boolean))) {
    erreurs.push(`termes : le titre « ${t} » est en double`);
  }
  for (const l of doublons(paquet.lieux_periodes.map(l => normaliserTitre(l.nom)).filter(Boolean))) {
    erreurs.push(`lieux_periodes : le nom « ${l} » est en double`);
  }
  return { paquet, erreurs, avertissements: clesInconnues(brut as Record<string, unknown>) };
}
