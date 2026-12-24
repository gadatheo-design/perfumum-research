/**
 * Lot S1 : relier un énoncé à la main, et le délier (administration).
 *
 * - Une plante ou une molécule se relie au sujet ou à l'objet : un pont accepté
 *   (rapprochements_proposes, méthode « manuel »), et la même écriture sur l'énoncé que
 *   l'acceptation d'une proposition (rapprochements.ts).
 * - Un axe, un thème ou un lieu-période se relie au « contexte » : un pont accepté, rien sur l'énoncé.
 * - Un article est un appui : une ligne d'enonce_entree_liens, sans import.
 * Une proposition qui vise déjà la même fiche est acceptée au lieu d'être écrite deux fois. Délier
 * archive, puis passe le pont à « Rejetée » (il ne sera plus proposé) ou retire la ligne d'appui.
 */
import type { PoolConnection, ResultSetHeader } from "mysql2/promise";
import { normalizeDoi } from "../_core/openalex";
import { motifContient } from "../db/ordreNaturel";
import { adresseDeCible, adresseDeLAxe } from "../../shared/enonces";
import { archiverLigne } from "./import";
import { ConflitRapprochement, ORIGINE_DECISION, deciderSansTransaction, libelleDePlante, relierLeChamp, refuserUnSecondPont } from "./rapprochements";

export const TYPES_A_RELIER = ["Taxon", "Molécule", "Article", "Axe", "Thème", "Lieu-période"] as const;
export type TypeARelier = (typeof TYPES_A_RELIER)[number];
export const CHAMPS_A_RELIER = ["sujet", "objet", "contexte"] as const;
export type ChampARelier = (typeof CHAMPS_A_RELIER)[number];
export const METHODE_MANUELLE = "manuel";
const RESULTATS_MAX = 20;

export class LienRefuse extends Error {
  constructor(
    readonly code: "NOT_FOUND" | "BAD_REQUEST",
    message: string
  ) {
    super(message);
  }
}

type Ligne = Record<string, any>;
async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  const [rows] = await conn.query(sql, params);
  return rows as Ligne[];
}

export interface CibleTrouvee {
  id: number;
  libelle: string;
  detail: string | null;
  adresse: string | null;
}

type Recherche = { table: string; sql: string; colonnes: string[]; ordre: string; liste?: true; lire: (r: Ligne) => CibleTrouvee };
const SANS_CASSE = "COLLATE utf8mb4_unicode_ci";

const RECHERCHES: Record<TypeARelier, Recherche> = {
  Taxon: {
    table: "plants",
    sql: "SELECT t.id, t.name, t.latin_name FROM plants t",
    colonnes: ["t.name", "t.latin_name"],
    ordre: "CHAR_LENGTH(t.name), t.name, t.id",
    lire: r => ({ id: Number(r.id), libelle: libelleDePlante(r), detail: r.latin_name ?? null, adresse: adresseDeCible("Taxon", Number(r.id)) }),
  },
  "Molécule": {
    table: "molecules",
    sql: "SELECT t.id, t.name, t.cas_number FROM molecules t",
    colonnes: ["t.name", "t.cas_number"],
    ordre: "CHAR_LENGTH(t.name), t.name, t.id",
    lire: r => ({ id: Number(r.id), libelle: String(r.name), detail: r.cas_number ? `CAS ${r.cas_number}` : null, adresse: adresseDeCible("Molécule", Number(r.id)) }),
  },
  Article: {
    table: "bibliography_entries",
    sql: "SELECT t.id, t.title, t.year, t.doi FROM bibliography_entries t",
    colonnes: ["t.title", "t.doi"],
    ordre: "t.year IS NULL, t.year DESC, t.id",
    lire: r => ({
      id: Number(r.id),
      libelle: String(r.title),
      detail: [r.year, normalizeDoi(r.doi)].filter(Boolean).join(" · ") || null,
      adresse: adresseDeCible("Article", Number(r.id)),
    }),
  },
  Axe: {
    table: "research_axes",
    sql: "SELECT t.id, t.code, t.name FROM research_axes t",
    colonnes: ["t.code", "t.name"],
    ordre: "t.sort_order, t.id",
    liste: true,
    lire: r => ({ id: Number(r.id), libelle: `${r.code} · ${r.name}`, detail: null, adresse: adresseDeLAxe(String(r.code)) }),
  },
  "Thème": {
    table: "thematic_axes",
    sql: `SELECT t.id, t.axis_code, t.name, a.code AS axe_code, a.name AS axe_nom FROM thematic_axes t
            LEFT JOIN theme_axe ta ON ta.thematic_axis_id = t.id LEFT JOIN research_axes a ON a.id = ta.research_axis_id`,
    colonnes: ["t.axis_code", "t.name", "a.code", "a.name"],
    ordre: "t.display_order, t.id",
    liste: true,
    lire: r => ({ id: Number(r.id), libelle: `${r.axis_code} · ${r.name}`, detail: r.axe_code ? `sous ${r.axe_code} · ${r.axe_nom}` : "sans axe", adresse: null }),
  },
  "Lieu-période": {
    table: "lieux_periodes",
    sql: "SELECT t.id, t.nom, t.type FROM lieux_periodes t",
    colonnes: ["t.nom"],
    ordre: "t.nom, t.id",
    liste: true,
    lire: r => ({ id: Number(r.id), libelle: String(r.nom), detail: r.type ?? null, adresse: null }),
  },
};

/** Les fiches à relier : par nom (sans casse ni accents), par identifiant, par CAS ou par DOI. Axes, thèmes et lieux-périodes : la liste entière si rien n'est écrit. */
export async function chercherCibles(conn: PoolConnection, type: TypeARelier, texte: string): Promise<{ cibles: CibleTrouvee[]; doiSansNotice: string | null }> {
  const r = RECHERCHES[type];
  const q = texte.trim();
  if (!q && !r.liste) return { cibles: [], doiSansNotice: null };
  const doi = type === "Article" ? normalizeDoi(q) : null;
  let where = "";
  const params: unknown[] = [];
  if (q) {
    const conditions = doi ? [] : r.colonnes.map(c => `${c} ${SANS_CASSE} LIKE ?`);
    params.push(...conditions.map(() => motifContient(q)));
    if (doi) {
      conditions.push(`t.doi ${SANS_CASSE} LIKE ?`);
      params.push(motifContient(doi));
    }
    if (/^\d{1,10}$/.test(q)) {
      conditions.push("t.id = ?");
      params.push(Number(q));
    }
    where = ` WHERE ${conditions.join(" OR ")}`;
  }
  // La fiche qui porte l'identifiant écrit passe avant les autres.
  const ordre = /^\d{1,10}$/.test(q) ? `t.id = ${Number(q)} DESC, ${r.ordre}` : r.ordre;
  const rows = await lignes(conn, `${r.sql}${where} ORDER BY ${ordre}${r.liste ? "" : ` LIMIT ${RESULTATS_MAX}`}`, params);
  const exactes = doi ? rows.filter(x => normalizeDoi(x.doi) === doi) : rows;
  return { cibles: exactes.map(r.lire), doiSansNotice: doi && !exactes.length ? doi : null };
}

async function lireCible(conn: PoolConnection, type: TypeARelier, id: number): Promise<CibleTrouvee> {
  const r = RECHERCHES[type];
  const [ligne] = await lignes(conn, `${r.sql} WHERE t.id = ?`, [id]);
  if (!ligne) throw new LienRefuse("NOT_FOUND", "La fiche à relier est introuvable.");
  return r.lire(ligne);
}

async function enTransaction<T>(conn: PoolConnection, faire: () => Promise<T>): Promise<T> {
  await conn.beginTransaction();
  try {
    const resultat = await faire();
    await conn.commit();
    return resultat;
  } catch (erreur) {
    await conn.rollback();
    throw erreur;
  }
}

async function verrouillerEnonce(conn: PoolConnection, id: number): Promise<void> {
  if (!(await lignes(conn, "SELECT id FROM enonces WHERE id = ? FOR UPDATE", [id])).length) throw new LienRefuse("NOT_FOUND", "Énoncé introuvable.");
}

export type ALier = { enonceId: number; type: TypeARelier; cibleId: number; champ?: ChampARelier; justification?: string | null };

/** Relie l'énoncé ; `deja` : le lien y était, rien n'est écrit. */
export async function relierEnonce(conn: PoolConnection, l: ALier, userId: number): Promise<{ deja: boolean }> {
  const justification = l.justification?.trim() || null;
  const surUnChamp = l.type === "Taxon" || l.type === "Molécule";
  if (l.type !== "Article" && (surUnChamp ? l.champ !== "sujet" && l.champ !== "objet" : l.champ !== "contexte")) {
    throw new LienRefuse("BAD_REQUEST", surUnChamp ? "Une plante ou une molécule se relie au sujet ou à l'objet de l'énoncé." : "Un axe, un thème ou un lieu-période se relie au contexte de l'énoncé.");
  }
  return enTransaction(conn, async () => {
    await verrouillerEnonce(conn, l.enonceId);
    const cible = await lireCible(conn, l.type, l.cibleId);

    if (l.type === "Article") {
      // Une proposition qui attendait cet article est acceptée ; elle pose le lien.
      const [proposition] = await lignes(
        conn,
        "SELECT id FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id = ? AND cible_type = 'Article' AND cible_id = ? AND statut = 'Candidate'",
        [l.enonceId, l.cibleId]
      );
      const [avant] = await lignes(conn, "SELECT id FROM enonce_entree_liens WHERE enonce_id = ? AND bibliography_entry_id = ?", [l.enonceId, l.cibleId]);
      if (proposition) await deciderSansTransaction(conn, Number(proposition.id), { decision: "Acceptée", justification: justification ?? "relié à la main" }, userId);
      else if (!avant) await conn.query("INSERT INTO enonce_entree_liens (enonce_id, bibliography_entry_id, import_id) VALUES (?, ?, NULL)", [l.enonceId, l.cibleId]);
      return { deja: Boolean(avant) };
    }

    const champ = l.champ!;
    const cle = `${RECHERCHES[l.type].table}:${l.cibleId}`;
    const [pont] = await lignes(
      conn,
      "SELECT id, statut FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id = ? AND champ = ? AND cible_cle = ? FOR UPDATE",
      [l.enonceId, champ, cle]
    );
    if (pont?.statut === "Acceptée") return { deja: true };
    if (pont) {
      await deciderSansTransaction(conn, Number(pont.id), { decision: "Acceptée", justification: justification ?? "relié à la main" }, userId);
      return { deja: false };
    }
    await refuserUnSecondPont(conn, l.enonceId, champ, null);
    const [insere] = await conn.query<ResultSetHeader>(
      `INSERT INTO rapprochements_proposes
         (objet_table, objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, statut, justification, decide_le, decide_par)
       VALUES ('enonces', ?, ?, ?, ?, ?, ?, ?, 'Acceptée', ?, CURRENT_TIMESTAMP, ?)`,
      [l.enonceId, champ, l.type, l.cibleId, cle, cible.libelle.slice(0, 500), METHODE_MANUELLE, justification, userId]
    );
    await relierLeChamp(conn, { id: insere.insertId, objet_id: l.enonceId, champ, cible_type: l.type, cible_id: l.cibleId, cible_cle: cle });
    return { deja: false };
  });
}

export type ADelier = { enonceId: number; rapprochementId?: number; articleId?: number; justification?: string | null };

export async function delierEnonce(conn: PoolConnection, d: ADelier, userId: number): Promise<void> {
  const justification = d.justification?.trim() || "délié à la main";
  await enTransaction(conn, async () => {
    await verrouillerEnonce(conn, d.enonceId);
    if (d.rapprochementId !== undefined) {
      const [pont] = await lignes(conn, "SELECT id, statut FROM rapprochements_proposes WHERE id = ? AND objet_table = 'enonces' AND objet_id = ?", [d.rapprochementId, d.enonceId]);
      if (!pont) throw new LienRefuse("NOT_FOUND", "Ce lien n'est pas celui de cet énoncé.");
      if (pont.statut !== "Acceptée") throw new ConflitRapprochement("Ce pont n'est pas accepté : rien à délier.");
      await deciderSansTransaction(conn, d.rapprochementId, { decision: "Rejetée", justification }, userId);
      return;
    }
    const [lien] = await lignes(conn, "SELECT id FROM enonce_entree_liens WHERE enonce_id = ? AND bibliography_entry_id = ? FOR UPDATE", [d.enonceId, d.articleId]);
    if (!lien) throw new LienRefuse("NOT_FOUND", "Cet énoncé ne s'appuie pas sur cet article.");
    await archiverLigne(conn, "enonce_entree_liens", Number(lien.id), `${justification} (compte ${userId})`, ORIGINE_DECISION, null);
    await conn.query("DELETE FROM enonce_entree_liens WHERE id = ?", [lien.id]);
    // La proposition acceptée qui l'avait posé passe à « Rejetée » : l'article ne sera pas reproposé.
    for (const p of await lignes(
      conn,
      "SELECT id FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id = ? AND cible_type = 'Article' AND cible_id = ? AND statut = 'Acceptée'",
      [d.enonceId, d.articleId]
    ))
      await deciderSansTransaction(conn, Number(p.id), { decision: "Rejetée", justification }, userId);
  });
}
