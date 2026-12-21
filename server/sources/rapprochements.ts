/**
 * Lot L2, étape 4 : rapprochements proposés, jamais appliqués seuls.
 *
 * Pour chaque énoncé, le sujet et l'objet sont rapprochés de ce que le site
 * connaît déjà :
 *   - plante (Taxon) ou molécule : d'abord par les identifiants lus dans le
 *     texte (Wikidata « Q… », PubChem « CID … »), puis par les noms et les
 *     synonymes (égalité après normalisation : accents, casse, ponctuation) ;
 *   - côté d'un ancien type de relation (« Entrée ↔ Contexte », ou un côté
 *     hors des six types) : thème (thematic_axes), terme ou lieu-période, par
 *     le nom.
 * Chaque proposition entre dans `rapprochements_proposes` avec le statut
 * « Candidate » et une confiance vide. Rien n'est appliqué : l'énoncé ne
 * change que lorsqu'un administrateur accepte, et sa ligne est d'abord
 * archivée. Aucune table existante n'est écrite.
 *
 * La recherche des DOI d'Entrées sans DOI par le titre est dans
 * ./doiParTitre.ts (suite 2 du lot L2, 12.12) : ses propositions entrent dans
 * la même table, sur bibliography_entries, avec la méthode « openalex-titre ».
 */
import type { PoolConnection, ResultSetHeader } from "mysql2/promise";
import { sqlInt } from "../db/sqlInt";
import { archiverLigne } from "./import";
import { normaliserTitre } from "./paquet";

type Ligne = Record<string, any>;

export const TYPES_OBJET = ["Entrée", "Contexte", "Terme", "Lieu-période", "Taxon", "Molécule"] as const;
export type TypeObjet = (typeof TYPES_OBJET)[number];
export const DECISIONS = ["Acceptée", "Rejetée"] as const;
export const STATUTS_RAPPROCHEMENT = ["Candidate", "Acceptée", "Rejetée"] as const;
export const ORIGINE_DECISION = "administration : rapprochements des sources";
/** Au plus tant de propositions par champ : au-delà, le nom est trop commun pour aider. */
export const PROPOSITIONS_PAR_CHAMP = 5;

export const RECHERCHE_DOI = {
  disponible: true as boolean,
  raison: "La recherche des DOI par le titre (OpenAlex) se lance plus bas, dans « DOI par le titre ».",
};

const SYNONYMES_DE_TYPE: Record<string, TypeObjet> = {
  entree: "Entrée",
  entrees: "Entrée",
  article: "Entrée",
  articles: "Entrée",
  source: "Entrée",
  sources: "Entrée",
  contexte: "Contexte",
  contextes: "Contexte",
  theme: "Contexte",
  themes: "Contexte",
  terme: "Terme",
  termes: "Terme",
  "lieu periode": "Lieu-période",
  "lieux periodes": "Lieu-période",
  "lieu periodes": "Lieu-période",
  taxon: "Taxon",
  taxons: "Taxon",
  plante: "Taxon",
  plantes: "Taxon",
  espece: "Taxon",
  especes: "Taxon",
  molecule: "Molécule",
  molecules: "Molécule",
  compose: "Molécule",
  composes: "Molécule",
};

/** Un libellé de type (« thème », « Plante ») → l'un des six types, ou null. */
export function typeCanonique(libelle: string | null | undefined): TypeObjet | null {
  return SYNONYMES_DE_TYPE[normaliserTitre(libelle)] ?? null;
}

function cotes(typeRelation: string | null | undefined): string[] {
  if (!typeRelation || !typeRelation.trim()) return [];
  return typeRelation
    .split(/\s*(?:↔|<->|<=>|⇄|→|->|—|–)\s*/)
    .map(s => s.trim())
    .filter(Boolean)
    .slice(0, 2);
}

/** « Taxon ↔ Molécule » → ["Taxon", "Molécule"] ; un côté inconnu ou absent → null. */
export function typesDesCotes(typeRelation: string | null | undefined): [TypeObjet | null, TypeObjet | null] {
  const c = cotes(typeRelation);
  return [typeCanonique(c[0]), typeCanonique(c[1])];
}

/** Un ancien type : un côté « Contexte » (thème, terme ou lieu, mêlés dans Notion) ou hors des six types. */
export function estAncienType(typeRelation: string | null | undefined): boolean {
  return cotes(typeRelation).some(c => {
    const t = typeCanonique(c);
    return t === null || t === "Contexte";
  });
}

/** Les identifiants Wikidata (Q…) et PubChem (CID …) écrits dans un texte, dans l'ordre. */
export function identifiantsDuTexte(texte: string | null | undefined): { wikidata: string[]; pubchem: number[] } {
  const t = texte ?? "";
  const wikidata = [...new Set([...t.matchAll(/\bQ[1-9]\d{0,9}\b/g)].map(m => m[0]))];
  const pubchem = [
    ...new Set(
      [...t.matchAll(/(?:\bCID\b|pubchem(?:\.ncbi\.nlm\.nih\.gov\/compound)?)\s*[:#=/]?\s*(\d{1,10})\b/gi)].map(m => Number(m[1]))
    ),
  ];
  return { wikidata, pubchem };
}

/** Les formes d'un nom à comparer : entier, sans la parenthèse, puis le contenu de chaque parenthèse. */
export function nomsATester(texte: string | null | undefined): string[] {
  if (!texte || !texte.trim()) return [];
  const formes = [
    normaliserTitre(texte),
    normaliserTitre(texte.replace(/\([^)]*\)/g, " ")),
    ...[...texte.matchAll(/\(([^)]*)\)/g)].map(m => normaliserTitre(m[1])),
  ];
  return [...new Set(formes.filter(f => f.length >= 2))];
}

// ── Les références du site ───────────────────────────────────────────────────

/** Une fiche du site visée par une proposition. */
export type CibleProposee = { type: TypeObjet; table: string; id: number; libelle: string };
type Cible = CibleProposee;
type Trouvee = Cible & { methode: string; indice: string };

/** Le libellé d'une plante dans une proposition : « nom (nom latin) ». */
export const libelleDePlante = (p: { name?: unknown; latin_name?: unknown }) =>
  p.latin_name ? `${p.name} (${p.latin_name})` : String(p.name ?? "");

/** L'indice d'une proposition, quand le champ trouve plus de fiches que le plafond. */
export const avecLeReste = (indice: string, reste: number) => (reste > 0 ? `${indice} ; ${reste} autre(s) non proposée(s)` : indice);

/**
 * Une proposition « Candidate » sur un champ d'énoncé, par INSERT IGNORE : une paire déjà
 * proposée, quel que soit son statut, ne l'est jamais deux fois (clé unique objet_table,
 * objet_id, champ, cible_cle). Rend vrai si la ligne est nouvelle.
 */
export async function insererProposition(
  conn: PoolConnection,
  p: { enonceId: number; champ: "sujet" | "objet"; cible: CibleProposee; methode: string; indice: string }
): Promise<boolean> {
  const [r] = await conn.query<ResultSetHeader>(
    `INSERT IGNORE INTO rapprochements_proposes
       (objet_table, objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, indice)
     VALUES ('enonces', ?, ?, ?, ?, ?, ?, ?, ?)`,
    [p.enonceId, p.champ, p.cible.type, p.cible.id, `${p.cible.table}:${p.cible.id}`, String(p.cible.libelle ?? "").slice(0, 500), p.methode, p.indice]
  );
  return r.affectedRows > 0;
}
type Index = Map<string, Array<Cible & { par: "nom" | "synonyme"; champ: string }>>;

type References = {
  plantesParQid: Map<string, Cible>;
  moleculesParQid: Map<string, Cible>;
  moleculesParCid: Map<number, Cible>;
  plantes: Index;
  molecules: Index;
  contextes: Index;
};

function ajouter(index: Index, nom: unknown, cible: Cible, par: "nom" | "synonyme", champ: string) {
  const cle = normaliserTitre(nom);
  if (cle.length < 2) return;
  const liste = index.get(cle) ?? [];
  if (!liste.some(c => c.table === cible.table && c.id === cible.id)) liste.push({ ...cible, par, champ });
  index.set(cle, liste);
}

function listeJson(valeur: unknown): string[] {
  let v = valeur;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(v)) return [];
  return v
    .map(x => (typeof x === "string" ? x : x && typeof x === "object" ? (x as Ligne).name ?? (x as Ligne).nom ?? null : null))
    .filter((x): x is string => typeof x === "string");
}

async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  const [rows] = await conn.query(sql, params);
  return rows as Ligne[];
}

async function lireReferences(conn: PoolConnection): Promise<References> {
  const r: References = {
    plantesParQid: new Map(),
    moleculesParQid: new Map(),
    moleculesParCid: new Map(),
    plantes: new Map(),
    molecules: new Map(),
    contextes: new Map(),
  };
  for (const p of await lignes(conn, "SELECT id, name, latin_name, genus, species, synonyms, wikidata_qid FROM plants")) {
    const c: Cible = { type: "Taxon", table: "plants", id: Number(p.id), libelle: libelleDePlante(p) };
    if (p.wikidata_qid) r.plantesParQid.set(String(p.wikidata_qid).trim(), c);
    ajouter(r.plantes, p.name, c, "nom", "nom");
    ajouter(r.plantes, p.latin_name, c, "nom", "nom latin");
    if (p.genus && p.species) ajouter(r.plantes, `${p.genus} ${p.species}`, c, "nom", "genre et espèce");
    for (const s of listeJson(p.synonyms)) ajouter(r.plantes, s, c, "synonyme", "synonyme");
  }
  for (const m of await lignes(conn, "SELECT id, name, name_en, wikidata_qid, pubchem_cid, pubchem_synonyms FROM molecules")) {
    const c: Cible = { type: "Molécule", table: "molecules", id: Number(m.id), libelle: m.name };
    if (m.wikidata_qid) r.moleculesParQid.set(String(m.wikidata_qid).trim(), c);
    if (m.pubchem_cid != null) r.moleculesParCid.set(Number(m.pubchem_cid), c);
    ajouter(r.molecules, m.name, c, "nom", "nom");
    ajouter(r.molecules, m.name_en, c, "nom", "nom anglais");
    for (const s of listeJson(m.pubchem_synonyms)) ajouter(r.molecules, s, c, "synonyme", "synonyme PubChem");
  }
  for (const t of await lignes(conn, "SELECT id, axis_code, name FROM thematic_axes")) {
    ajouter(r.contextes, t.name, { type: "Contexte", table: "thematic_axes", id: Number(t.id), libelle: `${t.axis_code} · ${t.name}` }, "nom", "thème");
  }
  for (const t of await lignes(conn, "SELECT id, titre FROM termes")) {
    ajouter(r.contextes, t.titre, { type: "Terme", table: "termes", id: Number(t.id), libelle: t.titre }, "nom", "terme");
  }
  for (const l of await lignes(conn, "SELECT id, nom FROM lieux_periodes")) {
    ajouter(r.contextes, l.nom, { type: "Lieu-période", table: "lieux_periodes", id: Number(l.id), libelle: l.nom }, "nom", "lieu-période");
  }
  return r;
}

/** Ce qu'on cherche pour un côté, d'après son type. */
function recherche(type: TypeObjet | null, libelle: string | undefined) {
  if (type === "Entrée") return null;
  if (type === "Taxon") return { plantes: true, molecules: false, contextes: [] as TypeObjet[], ancien: false };
  if (type === "Molécule") return { plantes: false, molecules: true, contextes: [] as TypeObjet[], ancien: false };
  if (type === "Terme" || type === "Lieu-période") return { plantes: false, molecules: false, contextes: [type], ancien: false };
  if (type === "Contexte" || (type === null && libelle)) {
    return { plantes: false, molecules: false, contextes: ["Contexte", "Terme", "Lieu-période"] as TypeObjet[], ancien: true };
  }
  // Pas de type de relation : on ne sait pas, on cherche plante et molécule.
  return { plantes: true, molecules: true, contextes: [] as TypeObjet[], ancien: false };
}

function trouver(refs: References, valeur: string | null, surLeSite: string | null, type: TypeObjet | null, libelleType: string | undefined): Trouvee[] {
  const quoi = recherche(type, libelleType);
  if (!quoi) return [];
  const trouvees: Trouvee[] = [];
  const pousser = (c: Cible, methode: string, indice: string) => {
    if (!trouvees.some(t => t.table === c.table && t.id === c.id)) trouvees.push({ ...c, methode, indice });
  };

  // 1. Les identifiants.
  if (quoi.plantes || quoi.molecules) {
    for (const [texte, ou] of [[valeur, "le texte"], [surLeSite, "« sur le site »"]] as const) {
      const ids = identifiantsDuTexte(texte);
      for (const q of ids.wikidata) {
        const p = quoi.plantes ? refs.plantesParQid.get(q) : undefined;
        if (p) pousser(p, "identifiant Wikidata", `${q} dans ${ou}`);
        const m = quoi.molecules ? refs.moleculesParQid.get(q) : undefined;
        if (m) pousser(m, "identifiant Wikidata", `${q} dans ${ou}`);
      }
      if (quoi.molecules) {
        for (const cid of ids.pubchem) {
          const m = refs.moleculesParCid.get(cid);
          if (m) pousser(m, "identifiant PubChem", `CID ${cid} dans ${ou}`);
        }
      }
    }
    if (trouvees.length) return trouvees;
  }

  // 2. Les noms et les synonymes.
  for (const [texte, ou] of [[valeur, "le texte"], [surLeSite, "« sur le site »"]] as const) {
    for (const forme of nomsATester(texte)) {
      const index: Index[] = [];
      if (quoi.plantes) index.push(refs.plantes);
      if (quoi.molecules) index.push(refs.molecules);
      if (quoi.contextes.length) index.push(refs.contextes);
      for (const ix of index) {
        for (const c of ix.get(forme) ?? []) {
          if (c.type !== "Taxon" && c.type !== "Molécule" && !quoi.contextes.includes(c.type)) continue;
          const methode = quoi.ancien ? "ancien type : nom" : c.par;
          pousser(c, methode, `« ${forme} » = ${c.champ} (${ou})`);
        }
      }
    }
  }
  return trouvees;
}

// ── Proposer ─────────────────────────────────────────────────────────────────

export async function proposerRapprochements(conn: PoolConnection) {
  const refs = await lireReferences(conn);
  const enonces = await lignes(
    conn,
    `SELECT id, sujet, objet, type_relation, sujet_sur_le_site, objet_sur_le_site, sujet_ref_id, objet_ref_id FROM enonces ORDER BY id`
  );
  const acceptes = new Set(
    (await lignes(conn, "SELECT objet_id, champ FROM rapprochements_proposes WHERE objet_table = 'enonces' AND statut = 'Acceptée'")).map(
      r => `${r.objet_id}:${r.champ}`
    )
  );
  let examines = 0;
  let trouvees = 0;
  let nouvelles = 0;
  const parMethode: Record<string, number> = {};
  for (const e of enonces) {
    const types = typesDesCotes(e.type_relation);
    const libelles = cotes(e.type_relation);
    for (const [i, champ] of (["sujet", "objet"] as const).entries()) {
      if (e[`${champ}_ref_id`] != null || acceptes.has(`${e.id}:${champ}`)) continue;
      examines++;
      const liste = trouver(refs, e[champ], e[`${champ}_sur_le_site`], types[i], libelles[i]);
      const gardees = liste.slice(0, PROPOSITIONS_PAR_CHAMP);
      for (const t of gardees) {
        trouvees++;
        const indice = avecLeReste(t.indice, liste.length - gardees.length);
        const cible: Cible = { type: t.type, table: t.table, id: t.id, libelle: t.libelle };
        if (await insererProposition(conn, { enonceId: Number(e.id), champ, cible, methode: t.methode, indice })) {
          nouvelles++;
          parMethode[t.methode] = (parMethode[t.methode] ?? 0) + 1;
        }
      }
    }
  }
  return { enonces: enonces.length, champsExamines: examines, trouvees, nouvelles, dejaProposees: trouvees - nouvelles, parMethode };
}

// ── Lire ─────────────────────────────────────────────────────────────────────

export type FiltresRapprochements = {
  statut?: string;
  cibleType?: string;
  methode?: string;
  enonceId?: number;
  q?: string;
  limite?: number;
  decalage?: number;
};

export async function listeRapprochements(conn: PoolConnection, f: FiltresRapprochements) {
  const conditions = ["r.objet_table = 'enonces'"];
  const params: unknown[] = [];
  for (const [col, v] of [["r.statut", f.statut], ["r.cible_type", f.cibleType], ["r.methode", f.methode]] as const) {
    if (v) {
      conditions.push(`${col} = ?`);
      params.push(v);
    }
  }
  if (f.enonceId) {
    conditions.push("r.objet_id = ?");
    params.push(f.enonceId);
  }
  if (f.q) {
    conditions.push("(e.cle LIKE ? OR e.assertion LIKE ? OR r.cible_libelle LIKE ?)");
    params.push(`%${f.q}%`, `%${f.q}%`, `%${f.q}%`);
  }
  const where = `WHERE ${conditions.join(" AND ")}`;
  const limite = sqlInt(f.limite ?? 100, { min: 1, max: 500 });
  const decalage = sqlInt(f.decalage ?? 0, { min: 0, max: 1_000_000 });
  const [{ total }] = await lignes(conn, `SELECT COUNT(*) AS total FROM rapprochements_proposes r JOIN enonces e ON e.id = r.objet_id ${where}`, params);
  const rows = await lignes(
    conn,
    `SELECT r.*, e.cle AS enonce_cle, e.assertion AS enonce_assertion, e.type_relation, e.sujet, e.objet
       FROM rapprochements_proposes r JOIN enonces e ON e.id = r.objet_id ${where}
      ORDER BY e.cle, r.champ, r.id LIMIT ${limite} OFFSET ${decalage}`,
    params
  );
  return {
    total: Number(total),
    lignes: rows.map(r => ({
      id: Number(r.id),
      enonceId: Number(r.objet_id),
      enonceCle: r.enonce_cle as string,
      enonceAssertion: r.enonce_assertion as string,
      typeRelation: r.type_relation as string | null,
      champ: r.champ as string,
      valeur: (r.champ === "sujet" ? r.sujet : r.objet) as string | null,
      cibleType: r.cible_type as string,
      cibleId: r.cible_id == null ? null : Number(r.cible_id),
      cibleCle: r.cible_cle as string,
      cibleLibelle: r.cible_libelle as string | null,
      methode: r.methode as string,
      indice: r.indice as string | null,
      statut: r.statut as string,
      confiance: r.confiance as string | null,
      justification: r.justification as string | null,
      decideLe: (r.decide_le ?? null) as Date | null,
      creeLe: r.cree_le as Date,
    })),
  };
}

const compter = async (conn: PoolConnection, sql: string) =>
  (await lignes(conn, sql)).map(r => ({ valeur: r.valeur as string | null, n: Number(r.n) }));

export async function resumeRapprochements(conn: PoolConnection) {
  const types = await compter(conn, "SELECT type_relation AS valeur, COUNT(*) AS n FROM enonces GROUP BY type_relation ORDER BY n DESC, valeur");
  const [{ n: sansDoi }] = await lignes(
    conn,
    `SELECT COUNT(*) AS n FROM entrees_notion en JOIN bibliography_entries be ON be.id = en.bibliography_entry_id
      WHERE (be.doi IS NULL OR be.doi = '') AND (en.doi IS NULL OR en.doi = '')`
  );
  return {
    // Les comptes servent de filtres à la liste des énoncés : les DOI par le titre (sur les fiches) ont leur section.
    parStatut: await compter(conn, "SELECT statut AS valeur, COUNT(*) AS n FROM rapprochements_proposes WHERE objet_table = 'enonces' GROUP BY statut ORDER BY valeur"),
    parCibleType: await compter(conn, "SELECT cible_type AS valeur, COUNT(*) AS n FROM rapprochements_proposes WHERE objet_table = 'enonces' GROUP BY cible_type ORDER BY valeur"),
    parMethode: await compter(conn, "SELECT methode AS valeur, COUNT(*) AS n FROM rapprochements_proposes WHERE objet_table = 'enonces' GROUP BY methode ORDER BY valeur"),
    typesRelation: types.map(t => ({ ...t, ancien: estAncienType(t.valeur), cotes: typesDesCotes(t.valeur) })),
    entreesSansDoi: Number(sansDoi),
    rechercheDoi: RECHERCHE_DOI,
  };
}

// ── Décider ──────────────────────────────────────────────────────────────────

export class ConflitRapprochement extends Error {}

export async function deciderRapprochement(
  conn: PoolConnection,
  id: number,
  d: { decision: (typeof DECISIONS)[number]; justification: string; confiance?: string | null },
  userId: number | null
): Promise<boolean> {
  await conn.beginTransaction();
  try {
    const [r] = await lignes(conn, "SELECT * FROM rapprochements_proposes WHERE id = ? FOR UPDATE", [id]);
    if (!r) {
      await conn.rollback();
      return false;
    }
    const champ = r.champ === "sujet" || r.champ === "objet" ? (r.champ as "sujet" | "objet") : null;
    const surUnEnonce = r.objet_table === "enonces" && champ !== null;
    if (d.decision === "Acceptée" && surUnEnonce) {
      const autres = await lignes(
        conn,
        "SELECT id FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id = ? AND champ = ? AND statut = 'Acceptée' AND id <> ?",
        [r.objet_id, champ, id]
      );
      if (autres.length) {
        throw new ConflitRapprochement(
          `Le ${champ} de cet énoncé a déjà un rapprochement accepté (n° ${autres[0].id}) : le rejeter d'abord.`
        );
      }
    }
    await archiverLigne(
      conn,
      "rapprochements_proposes",
      id,
      `décision : ${r.statut} → ${d.decision} — ${d.justification}${userId ? ` (compte ${userId})` : ""}`.slice(0, 255),
      ORIGINE_DECISION,
      null
    );
    await conn.query(
      "UPDATE rapprochements_proposes SET statut = ?, justification = ?, confiance = ?, decide_le = CURRENT_TIMESTAMP, decide_par = ? WHERE id = ?",
      [d.decision, d.justification, d.confiance ?? null, userId, id]
    );
    if (surUnEnonce) {
      const [e] = await lignes(conn, `SELECT id, ${champ}_type AS t, ${champ}_ref_id AS ref FROM enonces WHERE id = ? FOR UPDATE`, [r.objet_id]);
      if (e && d.decision === "Acceptée") {
        await archiverLigne(conn, "enonces", e.id, `rapprochement n° ${id} accepté : ${champ} → ${r.cible_type} ${r.cible_cle}`, ORIGINE_DECISION, null);
        await conn.query(`UPDATE enonces SET ${champ}_type = ?, ${champ}_ref_id = ? WHERE id = ?`, [r.cible_type, r.cible_id, e.id]);
      } else if (e && r.statut === "Acceptée" && e.ref != null && Number(e.ref) === Number(r.cible_id) && e.t === r.cible_type) {
        // Un rapprochement accepté puis rejeté : l'énoncé revient à « non rapproché ».
        await archiverLigne(conn, "enonces", e.id, `rapprochement n° ${id} rejeté après acceptation : ${champ} retiré`, ORIGINE_DECISION, null);
        await conn.query(`UPDATE enonces SET ${champ}_type = NULL, ${champ}_ref_id = NULL WHERE id = ?`, [e.id]);
      }
    }
    await conn.commit();
    return true;
  } catch (error) {
    await conn.rollback();
    throw error;
  }
}
