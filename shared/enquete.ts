/**
 * Lot X1 : le fil d'enquête et les épingles, en données. Le fil vit dans la page (sessionStorage, clé
 * CLE_DE_L_ENQUETE), jamais sur le serveur ; ici, ses opérations et ses deux exports.
 */
import { safeNextPath } from "./safeNextPath";
import { libelleDUnObjet } from "./objets";
import { couperLaQuestion } from "./exploration";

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
  /** Administration : l'objet n'est pas public. */
  prive?: boolean;
  /** Administration : la même adresse, telle qu'un visiteur peut la recevoir. */
  adressePublique?: string;
}
export interface Etape extends ObjetDeLEnquete {
  /** Date et heure ISO. */
  heure: string;
  /** Les sigles présents dans la vue. */
  sigles: string[];
  /** L'empreinte des lignes servies quand la vue a été lue ; absente tant qu'elle ne l'a pas été. */
  empreinte?: string;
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

/**
 * L'étape en cours suit les réglages de sa vue ; rend le même objet si rien ne change. À la même
 * adresse, l'empreinte gardée reste celle de la première lecture : c'est elle qui dit un changement.
 */
export function suivre(e: Enquete, objet: ObjetDeLEnquete, sigles: string[], empreinte?: string): Enquete {
  const d = derniere(e);
  if (!d || !memeObjet(d, objet)) return e;
  const gardee = d.adresse === objet.adresse && d.empreinte ? d.empreinte : empreinte;
  if (d.adresse === objet.adresse && d.nom === objet.nom && d.sigles.join() === sigles.join() && d.empreinte === gardee && d.prive === objet.prive && d.adressePublique === objet.adressePublique) return e;
  const suivie: Etape = { ...d, ...objet, sigles };
  if (gardee) suivie.empreinte = gardee;
  else delete suivie.empreinte;
  if (objet.prive === undefined) delete suivie.prive;
  if (objet.adressePublique === undefined) delete suivie.adressePublique;
  return { ...e, etapes: [...e.etapes.slice(0, -1), suivie] };
}

/** La dernière étape faite à cette adresse, si les données servies ne sont plus celles qu'elle a vues. */
export function etapeChangee(e: Enquete, adresse: string, empreinte: string | undefined): Etape | null {
  const faite = [...e.etapes].reverse().find(x => x.adresse === adresse && x.empreinte);
  return faite && empreinte && faite.empreinte !== empreinte ? faite : null;
}

/** Le fil sans ses étapes ni ses épingles privées, chaque adresse telle qu'un visiteur peut la recevoir. */
export function enquetePublique(e: Enquete): { enquete: Enquete; laissees: number } {
  const publier = <T extends ObjetDeLEnquete>(l: T[]): T[] =>
    l.filter(x => !x.prive).map(x => {
      const { prive: _prive, adressePublique, ...reste } = x;
      // Les sigles P et N ne se cochent que dans l'administration.
      const sigles = "sigles" in reste ? { sigles: (reste.sigles as string[]).filter(s => s !== "P" && s !== "N") } : {};
      return { ...reste, ...sigles, adresse: adressePublique ?? x.adresse } as unknown as T;
    });
  const enquete = { etapes: publier(e.etapes), epingles: publier(e.epingles) };
  return { enquete, laissees: e.etapes.length + e.epingles.length - enquete.etapes.length - enquete.epingles.length };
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

/** La question du lecteur, lue dans l'adresse de l'étape : elle n'est gardée qu'à un endroit. */
export function questionDe(o: ObjetDeLEnquete): string | null {
  const i = o.adresse.indexOf("?");
  // « q » n'est une question que dans une vue de l'explorateur : sa page, ou une fiche qui le porte.
  return i < 0 ? null : couperLaQuestion(new URLSearchParams(o.adresse.slice(i + 1).split("#")[0]).get("q"));
}

/** Une ligne par étape : nom, type, adresse, sigles présents, question. */
export function enMarkdown(e: Enquete, complet = false): string {
  const ligne = (o: ObjetDeLEnquete) => `[${enTexte(o.nom)}](${enAdresse(o.adresse)}) — ${libelleDUnObjet(o.type)}`;
  return [
    "# Fil d'enquête",
    "",
    ...(complet ? ["Export complet (administration) : ce fil peut nommer des objets non publics.", ""] : []),
    ...(e.etapes.length ? e.etapes.map((x, i) => `${i + 1}. ${ligne(x)}${x.prive ? " (non public)" : ""} — sigles : ${x.sigles.join(", ") || "aucun"} — ${x.heure}${questionDe(x) ? ` — question : ${enTexte(questionDe(x)!)}` : ""}`) : ["Aucune étape."]),
    ...(e.epingles.length ? ["", "## Épingles", "", ...e.epingles.map(x => `- ${ligne(x)}`)] : []),
    "",
  ].join("\n");
}

export const enJson = (e: Enquete, complet = false): string => JSON.stringify({ format: FORMAT_DE_L_ENQUETE, ...(complet ? { mention: "export complet (administration)" } : {}), etapes: e.etapes, epingles: e.epingles }, null, 2);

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
  const lu: ObjetDeLEnquete = { type, id, nom, adresse };
  if (typeof o.prive === "boolean") lu.prive = o.prive;
  const publique = court(o.adressePublique, 8000);
  if (publique && safeNextPath(publique) !== "/") lu.adressePublique = publique;
  return lu;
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
    const empreinte = court(x.empreinte, 64);
    return [{ ...o, heure: court(x.heure, 40) ?? "", sigles, ...(empreinte ? { empreinte } : {}) }];
  });
  const epingles = (Array.isArray(v.epingles) ? v.epingles : []).map(relire).filter((x): x is ObjetDeLEnquete => x !== null);
  return { etapes: etapes.slice(-ETAPES_MAX), epingles: epingles.slice(-EPINGLES_MAX) };
}
