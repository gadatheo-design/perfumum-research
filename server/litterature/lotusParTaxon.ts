/**
 * Lot N2, étape 5 : LOTUS n'écrit que sur une fiche par taxon.
 *
 * Avant ce lot, une lecture de LOTUS rapportait la composition d'un taxon à chaque fiche qui
 * portait son identifiant Wikidata : les 50 fiches de variétés de tabac recevaient chacune la
 * composition de l'espèce entière (39 873 couples sur la copie du 14.12).
 *
 * Règle : les énoncés d'un QID sont écrits sur une seule fiche.
 * - Si le QID est dans deploy/nettoyage/n2/n2-lotus-cibles.tsv (décisions de Ted), sa « fiche
 *   cible » : un identifiant, ou une clé E01 à E155 lue dans nettoyage_cles (fusions suivies). Une
 *   cible vide : le QID est sauté et compté, avec sa règle.
 * - Sinon, la fiche lue, fusions suivies. Lu sur plusieurs fiches distinctes sans cible : sauté.
 * Aucune autre fiche lue ne reçoit de couple. Sans le fichier, aperçu et application refusent.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { PoolConnection } from "mysql2/promise";
import { requete, texte } from "./commun";

export const FICHIER_CIBLES_LOTUS = "deploy/nettoyage/n2/n2-lotus-cibles.tsv";
const CLE_E = /^E\d{2,3}$/;

export type CibleLotus = { cible: string; regle: string };
export type QidSaute = { qid: string; regle: string; fichesLues: number[]; enonces: number };

let ciblesRemplacees: Map<string, CibleLotus> | null = null;

/** Pour les tests : des cibles données au lieu du fichier (null : le fichier de nouveau). */
export function remplacerCiblesLotus(cibles: Map<string, CibleLotus> | null): void {
  ciblesRemplacees = cibles;
}

export function lireCiblesLotus(fichier = path.resolve(process.cwd(), FICHIER_CIBLES_LOTUS)): Map<string, CibleLotus> {
  if (ciblesRemplacees) return ciblesRemplacees;
  if (!existsSync(fichier)) {
    throw new Error(`Fichier des cibles de LOTUS introuvable (${FICHIER_CIBLES_LOTUS}) : sans lui, LOTUS écrirait sur chaque fiche d'un taxon ; aperçu et application refusés.`);
  }
  const [tete, ...lignes] = readFileSync(fichier, "utf8").replace(/\r/g, "").split("\n").filter(l => l.trim());
  const entetes = tete.split("\t");
  const col = (nom: string) => {
    const i = entetes.indexOf(nom);
    if (i < 0) throw new Error(`${FICHIER_CIBLES_LOTUS} : colonne « ${nom} » absente.`);
    return i;
  };
  const [iQid, iCible, iRegle] = [col("QID"), col("fiche cible"), col("règle")];
  const cibles = new Map<string, CibleLotus>();
  for (const l of lignes) {
    const c = l.split("\t");
    const qid = (c[iQid] ?? "").trim();
    if (qid) cibles.set(qid, { cible: (c[iCible] ?? "").trim(), regle: (c[iRegle] ?? "").trim() });
  }
  return cibles;
}

async function lireSiPossible(conn: PoolConnection, sql: string, params: unknown[]) {
  try {
    return await requete(conn, sql, params);
  } catch (err) {
    if ((err as { code?: string })?.code === "ER_NO_SUCH_TABLE") return [];
    throw err;
  }
}

/** La fiche qui reste d'une plante, fusions suivies (lot N2). */
async function suivre(conn: PoolConnection, id: number): Promise<number> {
  let courant = id;
  for (let i = 0; i < 20; i++) {
    const [f] = await lireSiPossible(conn, "SELECT garde_id FROM fusions WHERE table_nom = 'plants' AND absorbe_id = ? ORDER BY id DESC LIMIT 1", [courant]);
    if (!f || Number(f.garde_id) === courant) break;
    courant = Number(f.garde_id);
  }
  return courant;
}

type AvecPlante = { plantId: number; planteQid: string; moleculeId: number; referenceQid: string; doi: string };

export type Ciblage<R> = { rapports: R[]; qidSautes: QidSaute[]; clesDesCibles: Map<number, string> };

/**
 * Ce que le fichier des cibles décide pour un QID ; null s'il n'en dit rien.
 * - `vide` : la cible est vide, le QID est sauté (sa règle dans `saute`) ;
 * - sinon `cible` : la fiche, fusions suivies ; ou `saute` si sa clé E n'est pas encore créée.
 */
export type DecisionQid = { cible: number | null; cle: string | null; saute: string | null; vide: boolean };

export async function decisionDuQid(conn: PoolConnection, qid: string, cibles: Map<string, CibleLotus> = lireCiblesLotus()): Promise<DecisionQid | null> {
  const decision = cibles.get(qid);
  if (!decision) return null;
  if (!decision.cible) return { cible: null, cle: null, saute: decision.regle || "aucune fiche cible", vide: true };
  if (CLE_E.test(decision.cible)) {
    const [c] = await lireSiPossible(conn, "SELECT ligne_id FROM nettoyage_cles WHERE cle = ? AND table_nom = 'plants'", [decision.cible]);
    if (!c) {
      // E01 à E18 : lot N2 ; E19 à E155 : lot N3 ; à partir de E156 : lot N4f (n2-creations.mjs --annexe=…).
      const n = Number(decision.cible.slice(1));
      const annexe = n > 155 ? " --annexe=n4f" : n > 18 ? " --annexe=n3" : "";
      return { cible: null, cle: decision.cible, saute: `clé ${decision.cible} absente de nettoyage_cles : lancer d'abord deploy/nettoyage/n2-creations.mjs${annexe}`, vide: false };
    }
    return { cible: await suivre(conn, Number(c.ligne_id)), cle: decision.cible, saute: null, vide: false };
  }
  return { cible: await suivre(conn, Number(decision.cible)), cle: null, saute: null, vide: false };
}

/**
 * Récrit la plante de chaque énoncé vers la fiche cible de son QID ; écarte les QID sautés.
 * `autresFichesLues` (lot L4) : les fiches d'une lecture qui portaient le QID sans le relire
 * (« même QID que la fiche N ») ; elles comptent comme lues pour la règle « plusieurs fiches ».
 */
export async function ciblerParTaxon<R extends AvecPlante>(conn: PoolConnection, rapports: R[], autresFichesLues: Map<string, number[]> = new Map()): Promise<Ciblage<R>> {
  const cibles = lireCiblesLotus();
  const parQid = new Map<string, R[]>();
  for (const r of rapports) parQid.set(r.planteQid, [...(parQid.get(r.planteQid) ?? []), r]);
  const existe = async (id: number) => (await requete(conn, "SELECT 1 AS un FROM plants WHERE id = ?", [id])).length > 0;

  const sortie: R[] = [];
  const qidSautes: QidSaute[] = [];
  const clesDesCibles = new Map<number, string>();
  const vus = new Set<string>();
  for (const [qid, enonces] of parQid) {
    const fichesLues = [...new Set([...enonces.map(e => e.plantId), ...(autresFichesLues.get(qid) ?? [])])].sort((a, b) => a - b);
    const sauter = (regle: string) => qidSautes.push({ qid, regle, fichesLues, enonces: enonces.length });
    let cible: number | null = null;
    const decision = await decisionDuQid(conn, qid, cibles);
    if (decision) {
      if (decision.saute !== null) {
        sauter(decision.saute);
        continue;
      }
      cible = decision.cible;
      if (decision.cle && cible !== null) clesDesCibles.set(cible, decision.cle);
    } else {
      const restantes = [...new Set(await Promise.all(fichesLues.map(id => suivre(conn, id))))];
      if (restantes.length > 1) {
        sauter(`plusieurs fiches lues (${restantes.join(", ")}), aucune cible dans ${FICHIER_CIBLES_LOTUS}`);
        continue;
      }
      cible = restantes[0];
    }
    if (cible === null || !Number.isInteger(cible) || !(await existe(cible))) {
      sauter(`fiche cible ${cibles.get(qid)?.cible ?? cible} absente de plants`);
      continue;
    }
    for (const e of enonces) {
      const cle = `${cible}:${e.moleculeId}:${e.referenceQid}:${e.doi}`;
      if (vus.has(cle)) continue;
      vus.add(cle);
      sortie.push({ ...e, plantId: cible });
    }
  }
  qidSautes.sort((a, b) => a.qid.localeCompare(b.qid));
  return { rapports: sortie, qidSautes, clesDesCibles };
}

/**
 * Lot L4, point 2 : les fiches d'une lecture, regroupées par QID. Un QID est lu une fois, sur une
 * seule fiche : sa cible du fichier des cibles si elle est parmi les fiches, sinon la plus petite.
 * Un QID à cible vide n'est pas lu (`saute`). Sans le fichier des cibles, la plus petite fiche.
 * La clé E de la cible et la cible elle-même sont rendues pour la liste avant lancement.
 */
export type GroupeDeLecture = { qid: string; fiches: number[]; lecteur: number | null; cible: number | null; cle: string | null; saute: string | null };

export async function groupesDeLecture(conn: PoolConnection, plantes: ReadonlyArray<{ id: number; qid: string }>): Promise<GroupeDeLecture[]> {
  let cibles: Map<string, CibleLotus>;
  try {
    cibles = lireCiblesLotus();
  } catch {
    cibles = new Map();
  }
  const parQid = new Map<string, number[]>();
  for (const p of plantes) parQid.set(p.qid, [...(parQid.get(p.qid) ?? []), p.id]);
  const groupes: GroupeDeLecture[] = [];
  for (const [qid, ids] of parQid) {
    const fiches = [...new Set(ids)].sort((a, b) => a - b);
    const decision = await decisionDuQid(conn, qid, cibles);
    if (decision?.vide) {
      groupes.push({ qid, fiches, lecteur: null, cible: null, cle: null, saute: decision.saute });
      continue;
    }
    const cible = decision?.cible ?? null;
    const lecteur = cible !== null && fiches.includes(cible) ? cible : fiches[0];
    groupes.push({ qid, fiches, lecteur, cible, cle: decision?.cle ?? null, saute: null });
  }
  return groupes.sort((a, b) => a.fiches[0] - b.fiches[0]);
}

/** Les noms des fiches cibles, pour l'aperçu. */
export async function nomsDesPlantes(conn: PoolConnection, ids: number[]): Promise<Map<number, string>> {
  if (!ids.length) return new Map();
  const lignes = await requete(conn, `SELECT id, name, latin_name FROM plants WHERE id IN (${ids.map(() => "?").join(", ")})`, ids);
  return new Map(lignes.map(l => [Number(l.id), texte(l.name) || texte(l.latin_name)]));
}
