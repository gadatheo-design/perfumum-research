/**
 * Lot N4c : des propositions entre les énoncés de Ted et les fiches du site, par le nom contenu.
 *
 * Le générateur du lot L2 (./rapprochements.ts) ne propose qu'à égalité : le champ entier, ou
 * une parenthèse, doit être le nom de la fiche. Ici, un nom suffit s'il est écrit dans le champ,
 * en mots entiers (« … , linalol, myrcène … »). Pour chaque énoncé et chaque champ (sujet, objet) :
 *
 *   1. un champ déjà relié (<champ>_ref_id) ou qui a un rapprochement accepté est passé ;
 *   2. le type du côté se lit dans type_relation : Taxon → les binômes des plantes, Molécule →
 *      les noms de molécules, Contexte (ou Lieu-période) → les lieux-périodes ; Entrée, Terme ou
 *      sans type → rien (les articles ont leurs liens ; les titres des termes et des thèmes sont
 *      de longues phrases) ;
 *   3. le texte est normalisé comme par normaliserTitre (accents, casse, ponctuation) ; un nom
 *      est « contenu » s'il apparaît en mots entiers ; de deux noms qui se chevauchent, seul le
 *      plus long reste ;
 *   4. les noms : le binôme d'une plante (deux mots, trois pour un hybride ; ni le genre seul, ni
 *      « sp. »), qui vise la fiche d'espèce, sinon une fiche publique non rattachée, jamais une
 *      matière, une variété ni une fiche masquée ; le nom ou le nom anglais d'une molécule (4
 *      lettres au moins ; toutes les fiches de ce nom, côte à côte ; pas les synonymes PubChem) ;
 *      le nom d'un lieu-période, et ce nom sans sa parenthèse ;
 *   5. au plus 5 propositions par champ, dans l'ordre du texte ; l'indice dit ce qui reste ;
 *   6. chaque proposition entre par INSERT IGNORE (méthode « nom contenu », statut « Candidate ») :
 *      une paire déjà proposée, rejetée comprise, ne l'est jamais deux fois, et elle est comptée à
 *      part.
 *
 * Rien n'est accepté d'office : Ted décide dans /admin/sources/rapprochements. Le texte des
 * énoncés ne sort que dans le --liste du script (deploy/nettoyage/n4c-propositions.mjs).
 */
import type { PoolConnection } from "mysql2/promise";
import { normaliserTitre } from "./paquet";
import {
  PROPOSITIONS_PAR_CHAMP,
  avecLeReste,
  insererProposition,
  libelleDePlante,
  typesDesCotes,
  type CibleProposee,
  type TypeObjet,
} from "./rapprochements";

type Ligne = Record<string, any>;
type Champ = "sujet" | "objet";

export const METHODE_NOM_CONTENU = "nom contenu";
/** Une molécule se cherche dans un texte libre si son nom a au moins tant de lettres. */
export const LETTRES_MIN_MOLECULE = 4;
/** Le --liste montre le texte d'un champ coupé à tant de caractères. */
export const TEXTE_MAX = 120;
const CHAMPS: Champ[] = ["sujet", "objet"];

// ── Les noms ─────────────────────────────────────────────────────────────────

type Entree = { nom: string; forme: string; mots: string[]; cibles: CibleProposee[]; masquees: number[]; sansEspece: number[] };
export type NomTrouve = { nom: string; forme: string; debut: number; fin: number; cibles: CibleProposee[]; masquees: number[]; sansEspece: number[] };

/** Les noms cherchés, rangés par leur premier mot (forme normalisée). */
export class IndexDeNoms {
  readonly parPremierMot = new Map<string, Entree[]>();
  private readonly parForme = new Map<string, Entree>();

  private entree(nom: string, forme: string): Entree | null {
    if (forme.length < 2) return null;
    let e = this.parForme.get(forme);
    if (!e) {
      e = { nom, forme, mots: forme.split(" "), cibles: [], masquees: [], sansEspece: [] };
      this.parForme.set(forme, e);
      const l = this.parPremierMot.get(e.mots[0]) ?? [];
      l.push(e);
      this.parPremierMot.set(e.mots[0], l);
    }
    return e;
  }

  /** Un nom qui vise une fiche ; la forme est normalisée par défaut. */
  ajouter(nom: string, cible: CibleProposee, forme = normaliserTitre(nom)) {
    const e = this.entree(nom, forme);
    if (e && !e.cibles.some(c => c.table === cible.table && c.id === cible.id)) e.cibles.push(cible);
  }

  /** Un binôme qui ne vise aucune fiche proposable : connu seulement d'une fiche masquée, ou d'une matière ou d'une variété. */
  noter(nom: string, forme: string, quoi: "masquees" | "sansEspece", ids: number[]) {
    const e = this.entree(nom, forme);
    if (e) for (const id of ids) if (!e[quoi].includes(id)) e[quoi].push(id);
  }
}

export const indexDeNoms = () => new IndexDeNoms();

/**
 * Les noms de l'index écrits dans un texte, en mots entiers, dans l'ordre du texte, chacun une
 * fois. Quand deux noms se chevauchent, le plus long reste (« acétate de linalyle », pas
 * « linalyle ») ; à longueur égale, le premier.
 */
export function nomsContenus(texte: string | null | undefined, index: IndexDeNoms): NomTrouve[] {
  const mots = normaliserTitre(texte).split(" ").filter(Boolean);
  const tous: NomTrouve[] = [];
  for (let i = 0; i < mots.length; i++) {
    for (const e of index.parPremierMot.get(mots[i]) ?? []) {
      if (i + e.mots.length > mots.length) continue;
      let egal = true;
      for (let k = 1; k < e.mots.length && egal; k++) egal = mots[i + k] === e.mots[k];
      if (egal) tous.push({ nom: e.nom, forme: e.forme, debut: i, fin: i + e.mots.length, cibles: e.cibles, masquees: e.masquees, sansEspece: e.sansEspece });
    }
  }
  tous.sort((a, b) => b.fin - b.debut - (a.fin - a.debut) || a.debut - b.debut);
  const gardes: NomTrouve[] = [];
  for (const t of tous) if (!gardes.some(g => t.debut < g.fin && g.debut < t.fin)) gardes.push(t);
  gardes.sort((a, b) => a.debut - b.debut);
  const vus = new Set<string>();
  return gardes.filter(g => (vus.has(g.forme) ? false : (vus.add(g.forme), true)));
}

/** Une molécule se cherche dans un texte libre si son nom a au moins 4 lettres (« THC » non). */
export const assezDeLettres = (nom: unknown) => (normaliserTitre(nom).match(/\p{L}/gu) ?? []).length >= LETTRES_MIN_MOLECULE;

/** Ce qui suit un genre sans être une épithète. */
const PAS_UNE_EPITHETE = new Set(["sp", "spp", "ssp", "subsp", "var", "cf", "aff", "sect", "ser", "nothosubsp", "forma", "cv", "x", "des", "del", "les", "the", "and", "aux", "sur"]);
const estGenre = (m: string | undefined) => !!m && /^\p{Lu}\p{Ll}+$/u.test(m);
const estEpithete = (m: string | undefined) =>
  !!m && /^\p{Ll}[\p{Ll}-]*\p{Ll}$/u.test(m) && m.replace(/-/g, "").length >= 3 && !PAS_UNE_EPITHETE.has(m);

/**
 * Le binôme d'un nom latin : genre et épithète (« Zorbalia fictiva L. » → « Zorbalia
 * fictiva ») ; un hybride compte trois mots (« Mentha x piperita »), cherché écrit « x » ou
 * « × » (normaliserTitre efface le « × »). Ni le genre seul, ni « sp. », ni un nom qui n'est pas
 * latin : null.
 */
export function binomeDe(latin: string | null | undefined): { ecrit: string; formes: string[] } | null {
  if (!latin) return null;
  let mots = String(latin).replace(/×/g, " × ").trim().split(/\s+/).filter(Boolean);
  if (mots[0] === "×") mots = mots.slice(1); // nothogenre
  const [genre, deuxieme, troisieme] = mots;
  if (!estGenre(genre)) return null;
  if (deuxieme === "x" || deuxieme === "×") {
    if (!estEpithete(troisieme)) return null;
    return {
      ecrit: `${genre} ${deuxieme} ${troisieme}`,
      formes: [...new Set([normaliserTitre(`${genre} x ${troisieme}`), normaliserTitre(`${genre} ${troisieme}`)])],
    };
  }
  if (!estEpithete(deuxieme)) return null;
  const ecrit = `${genre} ${deuxieme}`;
  return { ecrit, formes: [normaliserTitre(ecrit)] };
}

/** Les fiches trouvées dans un champ, dans l'ordre du texte, chacune une fois, coupées au plafond. */
export function repartirAuPlafond(trouves: NomTrouve[], plafond = PROPOSITIONS_PAR_CHAMP) {
  const toutes: Array<{ nom: string; forme: string; cible: CibleProposee }> = [];
  for (const t of trouves) {
    for (const cible of t.cibles) {
      if (!toutes.some(x => x.cible.table === cible.table && x.cible.id === cible.id)) toutes.push({ nom: t.nom, forme: t.forme, cible });
    }
  }
  return { gardees: toutes.slice(0, plafond), nonProposees: toutes.slice(plafond), reste: Math.max(0, toutes.length - plafond), trouvees: toutes.length };
}

/** « "<nom>" dans le sujet », et ce qui reste au-delà du plafond. */
export const indiceNomContenu = (nom: string, champ: Champ, reste: number) =>
  avecLeReste(`"${nom}" dans ${champ === "sujet" ? "le sujet" : "l'objet"}`, reste);

// ── Les fiches du site ───────────────────────────────────────────────────────

type Index = { plantes: IndexDeNoms; molecules: IndexDeNoms; lieux: IndexDeNoms; masquees: Set<number> };

async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  const [rows] = await conn.query(sql, params);
  return rows as Ligne[];
}

async function aLaTable(conn: PoolConnection, table: string): Promise<boolean> {
  const [{ n }] = await lignes(conn, "SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?", [table]);
  return Number(n) > 0;
}

async function aLaColonne(conn: PoolConnection, table: string, colonne: string): Promise<boolean> {
  const [{ n }] = await lignes(
    conn,
    "SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?",
    [table, colonne]
  );
  return Number(n) > 0;
}

async function lireIndex(conn: PoolConnection): Promise<Index> {
  if (!(await aLaColonne(conn, "plants", "nature"))) {
    throw new Error("plants.nature est absente : jouer d'abord la migration du lot N4 (deploy/schema/migrations/2026-12-20-lot-n4-relations.sql).");
  }
  const masquees = new Set(
    (await aLaTable(conn, "plantes_masquees")) ? (await lignes(conn, "SELECT plant_id FROM plantes_masquees")).map(r => Number(r.plant_id)) : []
  );
  const rattachees = new Set(
    (await aLaTable(conn, "plante_rattachements")) ? (await lignes(conn, "SELECT plant_id FROM plante_rattachements")).map(r => Number(r.plant_id)) : []
  );
  const ix: Index = { plantes: indexDeNoms(), molecules: indexDeNoms(), lieux: indexDeNoms(), masquees };

  // Les plantes, par binôme : la fiche d'espèce, sinon une fiche publique non rattachée.
  const parForme = new Map<string, { nom: string; fiches: Ligne[] }>();
  for (const p of await lignes(conn, "SELECT id, name, latin_name, genus, species, CAST(nature AS CHAR) AS nature FROM plants ORDER BY id")) {
    const binomes = [binomeDe(p.latin_name), p.genus && p.species ? binomeDe(`${p.genus} ${p.species}`) : null].filter(b => b !== null);
    for (const b of binomes) {
      for (const forme of b.formes) {
        const g = parForme.get(forme) ?? { nom: b.ecrit, fiches: [] };
        if (!g.fiches.some(f => f.id === p.id)) g.fiches.push(p);
        parForme.set(forme, g);
      }
    }
  }
  for (const [forme, { nom, fiches }] of parForme) {
    const especes = fiches.filter(f => f.nature === "espèce");
    const libres = fiches.filter(f => f.nature == null && !rattachees.has(Number(f.id)));
    const visibles = (l: Ligne[]) => l.filter(f => !masquees.has(Number(f.id)));
    const cibles = visibles(especes).length ? visibles(especes) : visibles(libres);
    if (cibles.length) {
      for (const f of cibles) ix.plantes.ajouter(nom, { type: "Taxon", table: "plants", id: Number(f.id), libelle: libelleDePlante(f) }, forme);
    } else if (especes.length || libres.length) {
      ix.plantes.noter(nom, forme, "masquees", [...especes, ...libres].map(f => Number(f.id)));
    } else {
      ix.plantes.noter(nom, forme, "sansEspece", fiches.map(f => Number(f.id)));
    }
  }

  // Les molécules : nom et nom anglais, 4 lettres au moins ; pas les synonymes PubChem.
  for (const m of await lignes(conn, "SELECT id, name, name_en FROM molecules ORDER BY id")) {
    const cible: CibleProposee = { type: "Molécule", table: "molecules", id: Number(m.id), libelle: String(m.name ?? "") };
    for (const nom of [m.name, m.name_en]) if (nom && assezDeLettres(nom)) ix.molecules.ajouter(String(nom).trim(), cible);
  }

  // Les lieux-périodes : le nom, puis le nom sans sa parenthèse.
  for (const l of await lignes(conn, "SELECT id, nom FROM lieux_periodes ORDER BY id")) {
    const cible: CibleProposee = { type: "Lieu-période", table: "lieux_periodes", id: Number(l.id), libelle: String(l.nom ?? "") };
    const nom = String(l.nom ?? "").trim();
    ix.lieux.ajouter(nom, cible);
    const sans = nom.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
    if (sans && sans !== nom) ix.lieux.ajouter(sans, cible);
  }
  return ix;
}

/** L'index cherché pour un côté, d'après son type ; null : rien n'est cherché. */
function indexDuCote(ix: Index, type: TypeObjet | null): IndexDeNoms | null {
  if (type === "Taxon") return ix.plantes;
  if (type === "Molécule") return ix.molecules;
  if (type === "Contexte" || type === "Lieu-période") return ix.lieux;
  return null; // Entrée, Terme, ou un côté sans type connu
}

// ── Proposer ─────────────────────────────────────────────────────────────────

type OuDansLEnonce = { enonceId: number; cle: string; champ: Champ };
export type PropositionNomContenu = OuDansLEnonce & { texte: string; nom: string; forme: string; cible: CibleProposee; indice: string };
export type Justesse = { methode: string; acceptees: number; rejetees: number; enAttente: number; justesse: number | null };

export type RapportNomContenu = {
  appliquer: boolean;
  entre: [number, number] | null;
  enonces: number;
  champs: { relies: number; acceptes: number; examines: Record<string, number>; sansRecherche: Record<string, number> };
  propositions: PropositionNomContenu[];
  dejaProposees: Array<OuDansLEnonce & { nom: string; cibleCle: string; cible: CibleProposee; statut: string; methode: string }>;
  binomesMasques: Array<OuDansLEnonce & { nom: string; fiches: number[] }>;
  binomesSansEspece: Array<OuDansLEnonce & { nom: string; fiches: number[] }>;
  plafonnes: Array<OuDansLEnonce & { trouvees: number; proposees: number; nonProposees: Array<{ nom: string; cible: CibleProposee }> }>;
  ecrites: number;
  comptes: ReturnType<typeof compter>;
  justesse: Justesse[];
};

const plus = (o: Record<string, number>, k: string, n = 1) => {
  o[k] = (o[k] ?? 0) + n;
};

function compter(r: Omit<RapportNomContenu, "comptes" | "justesse">, sansLien: Set<number>, masquees: Set<number>) {
  const parType: Record<string, number> = {};
  const parChamp = new Map<string, number>();
  for (const p of r.propositions) {
    plus(parType, p.cible.type);
    parChamp.set(`${p.enonceId}:${p.champ}`, (parChamp.get(`${p.enonceId}:${p.champ}`) ?? 0) + 1);
  }
  const plafonnes = new Set(r.plafonnes.map(p => `${p.enonceId}:${p.champ}`));
  const enonces = new Set(r.propositions.map(p => p.enonceId));
  const dejaProposeesParStatut: Record<string, number> = {};
  for (const d of r.dejaProposees) plus(dejaProposeesParStatut, d.statut);
  const champs = [...parChamp.entries()];
  return {
    propositions: r.propositions.length,
    parType,
    parMethode: (r.propositions.length ? { [METHODE_NOM_CONTENU]: r.propositions.length } : {}) as Record<string, number>,
    champs: parChamp.size,
    surUnSujet: r.propositions.filter(p => p.champ === "sujet").length,
    surUnObjet: r.propositions.filter(p => p.champ === "objet").length,
    enonces: enonces.size,
    enoncesSansLien: [...enonces].filter(e => sansLien.has(e)).length,
    nomsDistincts: new Set(r.propositions.map(p => p.forme)).size,
    champsAUneProposition: champs.filter(([k, n]) => n === 1 && !plafonnes.has(k)).length,
    champsDeDeuxACinq: champs.filter(([k, n]) => n > 1 && !plafonnes.has(k)).length,
    champsPlafonnes: champs.filter(([k]) => plafonnes.has(k)).length,
    fichesMasqueesVisees: r.propositions.filter(p => p.cible.table === "plants" && masquees.has(p.cible.id)).length,
    termes: r.propositions.filter(p => p.cible.type === "Terme").length,
    themes: r.propositions.filter(p => p.cible.table === "thematic_axes").length,
    dejaProposeesParStatut,
  };
}

/**
 * Cherche les noms contenus dans le sujet et l'objet des énoncés et propose les fiches visées.
 * Sans `appliquer`, n'écrit rien. `entre` borne les identifiants d'énoncé (tests, essais).
 */
export async function proposerParNomContenu(
  conn: PoolConnection,
  o: { appliquer?: boolean; entre?: [number, number] | null } = {}
): Promise<RapportNomContenu> {
  const appliquer = o.appliquer === true;
  const entre = o.entre ?? null;
  const ix = await lireIndex(conn);
  const borne = entre ? " AND objet_id BETWEEN ? AND ?" : "";
  const enonces = await lignes(
    conn,
    `SELECT id, cle, sujet, objet, type_relation, sujet_ref_id, objet_ref_id FROM enonces${entre ? " WHERE id BETWEEN ? AND ?" : ""} ORDER BY id`,
    entre ?? []
  );
  const existantes = new Map<string, { statut: string; methode: string }>();
  const acceptes = new Set<string>();
  for (const r of await lignes(conn, `SELECT objet_id, champ, cible_cle, statut, methode FROM rapprochements_proposes WHERE objet_table = 'enonces'${borne}`, entre ?? [])) {
    existantes.set(`${r.objet_id}:${r.champ}:${r.cible_cle}`, { statut: String(r.statut), methode: String(r.methode) });
    if (r.statut === "Acceptée") acceptes.add(`${r.objet_id}:${r.champ}`);
  }

  const r: Omit<RapportNomContenu, "comptes" | "justesse"> = {
    appliquer,
    entre,
    enonces: enonces.length,
    champs: { relies: 0, acceptes: 0, examines: {}, sansRecherche: {} },
    propositions: [],
    dejaProposees: [],
    binomesMasques: [],
    binomesSansEspece: [],
    plafonnes: [],
    ecrites: 0,
  };
  const sansLien = new Set<number>();

  if (appliquer) await conn.beginTransaction();
  try {
    for (const e of enonces) {
      const enonceId = Number(e.id);
      const types = typesDesCotes(e.type_relation);
      if (e.sujet_ref_id == null && e.objet_ref_id == null && !acceptes.has(`${enonceId}:sujet`) && !acceptes.has(`${enonceId}:objet`)) sansLien.add(enonceId);
      for (const [i, champ] of CHAMPS.entries()) {
        if (e[`${champ}_ref_id`] != null) {
          r.champs.relies++;
          continue;
        }
        if (acceptes.has(`${enonceId}:${champ}`)) {
          r.champs.acceptes++;
          continue;
        }
        const type = types[i];
        const index = indexDuCote(ix, type);
        if (!index) {
          plus(r.champs.sansRecherche, type ?? "sans type");
          continue;
        }
        plus(r.champs.examines, type ?? "sans type");
        const ou: OuDansLEnonce = { enonceId, cle: String(e.cle), champ };
        const trouves = nomsContenus(e[champ], index);
        for (const t of trouves) {
          if (t.cibles.length) continue;
          if (t.masquees.length) r.binomesMasques.push({ ...ou, nom: t.nom, fiches: t.masquees });
          else if (t.sansEspece.length) r.binomesSansEspece.push({ ...ou, nom: t.nom, fiches: t.sansEspece });
        }
        const { gardees, nonProposees, reste, trouvees } = repartirAuPlafond(trouves);
        if (reste > 0) r.plafonnes.push({ ...ou, trouvees, proposees: gardees.length, nonProposees: nonProposees.map(n => ({ nom: n.nom, cible: n.cible })) });
        for (const g of gardees) {
          const cibleCle = `${g.cible.table}:${g.cible.id}`;
          const deja = existantes.get(`${enonceId}:${champ}:${cibleCle}`);
          if (deja) {
            r.dejaProposees.push({ ...ou, nom: g.nom, cibleCle, cible: g.cible, statut: deja.statut, methode: deja.methode });
            continue;
          }
          const indice = indiceNomContenu(g.nom, champ, reste);
          r.propositions.push({ ...ou, texte: String(e[champ] ?? ""), nom: g.nom, forme: g.forme, cible: g.cible, indice });
          if (appliquer && (await insererProposition(conn, { enonceId, champ, cible: g.cible, methode: METHODE_NOM_CONTENU, indice }))) r.ecrites++;
        }
      }
    }
    if (appliquer) await conn.commit();
  } catch (erreur) {
    if (appliquer) await conn.rollback();
    throw erreur;
  }
  return { ...r, comptes: compter(r, sansLien, ix.masquees), justesse: await justesseParMethode(conn, entre) };
}

// ── La justesse ──────────────────────────────────────────────────────────────

/**
 * Par méthode, les propositions sur les énoncés acceptées, rejetées ou en attente ; la justesse
 * est acceptées / (acceptées + rejetées), vide tant que rien n'est décidé.
 */
export async function justesseParMethode(conn: PoolConnection, entre: [number, number] | null = null): Promise<Justesse[]> {
  const rows = await lignes(
    conn,
    `SELECT methode, statut, COUNT(*) AS n FROM rapprochements_proposes
      WHERE objet_table = 'enonces'${entre ? " AND objet_id BETWEEN ? AND ?" : ""}
      GROUP BY methode, statut`,
    entre ?? []
  );
  const parMethode = new Map<string, Justesse>();
  for (const l of rows) {
    const methode = String(l.methode);
    const j = parMethode.get(methode) ?? { methode, acceptees: 0, rejetees: 0, enAttente: 0, justesse: null };
    const n = Number(l.n);
    if (l.statut === "Acceptée") j.acceptees += n;
    else if (l.statut === "Rejetée") j.rejetees += n;
    else j.enAttente += n;
    parMethode.set(methode, j);
  }
  return [...parMethode.values()]
    .map(j => ({ ...j, justesse: j.acceptees + j.rejetees ? j.acceptees / (j.acceptees + j.rejetees) : null }))
    .sort((a, b) => a.methode.localeCompare(b.methode, "fr"));
}

// ── Le --liste ───────────────────────────────────────────────────────────────

const couper = (t: unknown, max = TEXTE_MAX) => {
  const s = String(t ?? "").replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max)}…` : s;
};
const liste = (o: Record<string, number>) =>
  Object.entries(o)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"))
    .map(([k, n]) => `${k} ${n}`)
    .join(", ") || "aucun";
const fiche = (c: CibleProposee) => `${c.type} ${c.table}:${c.id} ${c.libelle}`;
const ou = (x: OuDansLEnonce) => `${x.cle} · ${x.champ}`;
const pourcent = (x: number) => `${Math.round(x * 1000) / 10} %`.replace(".", ",");

/** Ce que le script affiche : pour Ted seul, dans le Shell (le texte des champs y figure). */
export function decrireNomContenu(r: RapportNomContenu): string {
  const c = r.comptes;
  const L: string[] = [];
  L.push("=== Propositions « nom contenu » : des énoncés de Ted aux fiches du site (lot N4c) ===", "");
  L.push(`Énoncés lus : ${r.enonces}${r.entre ? ` (identifiants ${r.entre[0]} à ${r.entre[1]})` : ""}.`);
  L.push(`Champs passés : reliés ${r.champs.relies}, avec un rapprochement accepté ${r.champs.acceptes}.`);
  L.push(`Champs examinés, par type du côté : ${liste(r.champs.examines)} ; sans recherche : ${liste(r.champs.sansRecherche)}.`, "");
  L.push(
    `${c.propositions} propositions ${r.appliquer ? `nouvelles (écrites : ${r.ecrites})` : "à écrire"}, statut « Candidate » ; par type : ${liste(c.parType)} ; par méthode : ${liste(c.parMethode)}.`
  );
  L.push(`  sur ${c.champs} champs (${c.surUnSujet} propositions sur un sujet, ${c.surUnObjet} sur un objet) de ${c.enonces} énoncés, dont ${c.enoncesSansLien} encore sans aucun lien ;`);
  L.push(`  ${c.nomsDistincts} noms distincts ; ${c.champsAUneProposition} champs à une seule proposition, ${c.champsDeDeuxACinq} à deux à cinq, ${c.champsPlafonnes} plafonnés à ${PROPOSITIONS_PAR_CHAMP} ;`);
  L.push(`  fiches masquées visées : ${c.fichesMasqueesVisees} ; termes : ${c.termes} ; thèmes : ${c.themes}.`, "");

  if (r.propositions.length) {
    L.push("Une ligne par proposition : énoncé · champ · nom trouvé → fiche visée ; texte du champ :");
    for (const p of r.propositions) L.push(`  ${ou(p)} · « ${p.nom} » → ${fiche(p.cible)} ; « ${couper(p.texte)} »`);
    L.push("");
  }
  L.push(`Paires déjà proposées, jamais reproposées : ${r.dejaProposees.length}${r.dejaProposees.length ? ` (${liste(c.dejaProposeesParStatut)})` : ""}.`);
  for (const d of r.dejaProposees) L.push(`  ${ou(d)} · « ${d.nom} » → ${fiche(d.cible)} : ${d.statut} (méthode « ${d.methode} »)`);
  L.push(`Binômes connus seulement par une fiche masquée, listés et non proposés : ${r.binomesMasques.length}.`);
  for (const b of r.binomesMasques) L.push(`  ${ou(b)} · « ${b.nom} » : fiche(s) ${b.fiches.join(", ")}`);
  L.push(`Binômes portés seulement par une matière ou une variété, non proposés : ${r.binomesSansEspece.length}.`);
  for (const b of r.binomesSansEspece) L.push(`  ${ou(b)} · « ${b.nom} » : fiche(s) ${b.fiches.join(", ")}`);
  L.push(`Champs plafonnés à ${PROPOSITIONS_PAR_CHAMP} propositions : ${r.plafonnes.length}.`);
  for (const p of r.plafonnes) {
    L.push(`  ${ou(p)} : ${p.trouvees} fiches trouvées, ${p.proposees} proposées ; non proposées : ${p.nonProposees.map(n => `« ${n.nom} » ${n.cible.table}:${n.cible.id}`).join(", ")}`);
  }
  L.push("", "Justesse par méthode (décisions de Ted ; justesse = acceptées / (acceptées + rejetées)) :");
  if (!r.justesse.length) L.push("  aucune proposition sur les énoncés.");
  for (const j of r.justesse) {
    L.push(
      `  ${j.methode} : acceptées ${j.acceptees}, rejetées ${j.rejetees}, en attente ${j.enAttente} ; justesse ${j.justesse === null ? "— (rien de décidé)" : `${pourcent(j.justesse)} (${j.acceptees} / ${j.acceptees + j.rejetees})`}`
    );
  }
  L.push("", r.appliquer ? `Écrit : ${r.ecrites} propositions « Candidate ». À décider dans /admin/sources/rapprochements, filtre « ${METHODE_NOM_CONTENU} ».` : "Rien n'a été écrit (--appliquer pour écrire).");
  return L.join("\n");
}
