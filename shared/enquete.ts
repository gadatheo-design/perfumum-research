/**
 * Lot X1 : le fil d'enquête et les épingles, en données. Le fil vit dans la page (sessionStorage, clé
 * CLE_DE_L_ENQUETE), jamais sur le serveur ; ici, ses opérations et ses deux exports.
 */
import { safeNextPath } from "./safeNextPath";
import { libelleDUnObjet } from "./objets";

export const CLE_DE_L_ENQUETE = "perfumum-enquete";
export const FORMAT_DE_L_ENQUETE = "perfumum-enquete/1";
const ETAPES_MAX = 200;
const EPINGLES_MAX = 50;

export interface ObjetDeLEnquete {
  type: string;
  id: number | string;
  nom: string;
  /** L'adresse complète, sélection comprise. */
  adresse: string;
}
export interface Etape extends ObjetDeLEnquete {
  /** Date et heure ISO. */
  heure: string;
  /** Les sigles présents dans la vue. */
  sigles: string[];
}
export interface Enquete {
  etapes: Etape[];
  epingles: ObjetDeLEnquete[];
}

export const enqueteVide = (): Enquete => ({ etapes: [], epingles: [] });
type Reference = Pick<ObjetDeLEnquete, "type" | "id">;
export const memeObjet = (a: Reference, b: Reference) => a.type === b.type && String(a.id) === String(b.id);

const derniere = (e: Enquete) => e.etapes[e.etapes.length - 1];

/** Un passage : l'objet quitté, s'il n'est pas déjà la dernière étape, puis l'objet ouvert. */
export function empiler(e: Enquete, depart: Etape, arrivee: Etape): Enquete {
  const etapes = derniere(e) && memeObjet(derniere(e), depart) ? [...e.etapes.slice(0, -1), depart] : [...e.etapes, depart];
  return { ...e, etapes: [...etapes, arrivee].slice(-ETAPES_MAX) };
}

/** L'étape en cours suit les réglages de sa vue ; rend le même objet si rien ne change. */
export function suivre(e: Enquete, objet: ObjetDeLEnquete, sigles: string[]): Enquete {
  const d = derniere(e);
  if (!d || !memeObjet(d, objet) || (d.adresse === objet.adresse && d.nom === objet.nom && d.sigles.join() === sigles.join())) return e;
  return { ...e, etapes: [...e.etapes.slice(0, -1), { ...d, ...objet, sigles }] };
}

/** « Repartir d'ici » : le fil s'arrête après cette étape. */
export const couperApres = (e: Enquete, rang: number): Enquete => ({ ...e, etapes: e.etapes.slice(0, rang + 1) });

export const estEpingle = (e: Enquete, o: Reference) => e.epingles.some(x => memeObjet(x, o));
export function epingler(e: Enquete, o: ObjetDeLEnquete): Enquete {
  return estEpingle(e, o) ? e : { ...e, epingles: [...e.epingles, o].slice(-EPINGLES_MAX) };
}
export const desepingler = (e: Enquete, o: Reference): Enquete => ({ ...e, epingles: e.epingles.filter(x => !memeObjet(x, o)) });

// ——— Les exports ———

const enTexte = (t: string) => t.replace(/[\\`*_[\]<>]/g, "\\$&").replace(/\s+/g, " ");
const enAdresse = (t: string) => t.replace(/[()<>\s]/g, c => `%${c.charCodeAt(0).toString(16).padStart(2, "0")}`);

/** Une ligne par étape : nom, type, adresse, sigles présents. */
export function enMarkdown(e: Enquete): string {
  const ligne = (o: ObjetDeLEnquete) => `[${enTexte(o.nom)}](${enAdresse(o.adresse)}) — ${libelleDUnObjet(o.type)}`;
  return [
    "# Fil d'enquête",
    "",
    ...(e.etapes.length ? e.etapes.map((x, i) => `${i + 1}. ${ligne(x)} — sigles : ${x.sigles.join(", ") || "aucun"} — ${x.heure}`) : ["Aucune étape."]),
    ...(e.epingles.length ? ["", "## Épingles", "", ...e.epingles.map(x => `- ${ligne(x)}`)] : []),
    "",
  ].join("\n");
}

export const enJson = (e: Enquete): string => JSON.stringify({ format: FORMAT_DE_L_ENQUETE, etapes: e.etapes, epingles: e.epingles }, null, 2);

const court = (v: unknown, max: number): string | null => (typeof v === "string" && v.length > 0 && v.length <= max ? v : null);

/** Un objet relu : une adresse du site seulement ; null si une partie manque. */
function relire(v: unknown): ObjetDeLEnquete | null {
  const o = v as Record<string, unknown> | null;
  if (!o || typeof o !== "object") return null;
  const type = court(o.type, 60);
  const nom = court(o.nom, 1000);
  const adresse = court(o.adresse, 8000);
  const id = typeof o.id === "number" ? o.id : court(o.id, 200);
  if (!type || !nom || id === null || !adresse || (adresse !== "/" && safeNextPath(adresse) === "/")) return null;
  return { type, id, nom, adresse };
}

/** Relit un fil exporté, ou celui que la page garde ; ce qui ne se lit pas est écarté. Rend null si le fichier n'en est pas un. */
export function lireEnquete(texte: string): Enquete | null {
  let v: Record<string, unknown>;
  try {
    v = JSON.parse(texte);
  } catch {
    return null;
  }
  if (v?.format !== FORMAT_DE_L_ENQUETE || !Array.isArray(v.etapes)) return null;
  const etapes = v.etapes.flatMap((x): Etape[] => {
    const o = relire(x);
    if (!o) return [];
    const sigles = Array.isArray(x.sigles) ? x.sigles.filter((s: unknown) => typeof s === "string" && s.length === 1) : [];
    return [{ ...o, heure: court(x.heure, 40) ?? "", sigles }];
  });
  const epingles = (Array.isArray(v.epingles) ? v.epingles : []).map(relire).filter((x): x is ObjetDeLEnquete => x !== null);
  return { etapes: etapes.slice(-ETAPES_MAX), epingles: epingles.slice(-EPINGLES_MAX) };
}
