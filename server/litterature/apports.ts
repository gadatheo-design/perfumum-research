/**
 * Lot R1, partie 4 : « Ce que les articles apportent » à une fiche plante ou molécule
 * (litterature.apports, publique, lecture seule).
 *
 * Pour chaque article :
 *   - « rapporte » : les couples de méthode A de la fiche qu'il rapporte (molécules d'une plante,
 *     plantes d'une molécule), statut automatique ou validé ; V si l'un est validé, sinon L ;
 *     12 noms au plus, puis « et N autres » vers la page de l'article ;
 *   - « en traite » : son lien de bibliography_entity_links vers la fiche, avec son sigle.
 * Ordre et blocs : shared/apports.ts. 20 articles par page.
 *
 * Pour un visiteur : ni fiche masquée, ni lien P ou N ; sur une fiche molécule, aucune plante
 * masquée n'est ni montrée ni comptée. (La fiche d'une plante masquée répond NOT_FOUND : routeur.)
 */
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "../db/mysqlPool";
import { lireProvenance, type Provenance } from "../../shared/provenance";
import {
  adresseDeLaSuite,
  APPORTS_PAR_PAGE,
  rangerApports,
  resumerRapport,
  troisAuteurs,
  type ApportBrut,
  type BlocDApport,
  type EntiteRapportee,
} from "../../shared/apports";

type Ligne = Record<string, any>;

const PUBLICS = "('automatique', 'validé')";

async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  try {
    const [rows] = await conn.query(sql, params);
    return Array.isArray(rows) ? (rows as Ligne[]) : [];
  } catch (erreur) {
    // Une table du lot L3 absente de cette base (Manus, ancienne base) : rien à lire.
    if ((erreur as { code?: string })?.code === "ER_NO_SUCH_TABLE") return [];
    throw erreur;
  }
}

const texte = (v: unknown): string => (v === null || v === undefined ? "" : String(v).trim());

export interface OptionsApports {
  type: "plante" | "molecule";
  id: number;
  page: number;
  admin: boolean;
  plantesMasquees: Set<number>;
  fichesMasquees: Set<number>;
}

export interface ArticleQuiApporte {
  id: number;
  titre: string;
  auteurs: string | null;
  annee: number | null;
  revue: string | null;
  adresse: string;
  bloc: BlocDApport;
  rapporte: { nombre: number; sigle: "V" | "L"; entites: EntiteRapportee[]; autres: number; adresseSuite: string } | null;
  traite: { sigle: Provenance } | null;
}

export interface ApportsDesArticles {
  page: number;
  parPage: number;
  total: number;
  comptes: Record<BlocDApport, number>;
  articles: ArticleQuiApporte[];
}

export async function apportsDesArticles(o: OptionsApports): Promise<ApportsDesArticles> {
  const page = Math.max(1, Math.trunc(o.page));
  const plantes = o.admin ? new Set<number>() : o.plantesMasquees;
  const fiches = o.admin ? new Set<number>() : o.fichesMasquees;
  return withMysqlConnection(async conn => {
    // Les couples de la fiche rapportés par chaque article (même lecture que « Rapporté dans »).
    const colonne = o.type === "plante" ? "plant_id" : "molecule_id";
    const autreColonne = o.type === "plante" ? "molecule_id" : "plant_id";
    const parArticle = new Map<number, ApportBrut & { autres: Set<number> }>();
    const article = (id: number) => {
      if (!parArticle.has(id)) parArticle.set(id, { id, annee: null, rapporte: null, traite: null, autres: new Set() });
      return parArticle.get(id)!;
    };
    for (const r of await lignes(
      conn,
      `SELECT l.bibliography_entry_id AS fiche, l.plant_id, l.molecule_id, l.statut FROM litterature_liens l
        WHERE l.methode = 'A' AND l.${colonne} = ? AND l.statut IN ${PUBLICS}`,
      [o.id]
    )) {
      if (plantes.has(Number(r.plant_id))) continue;
      const a = article(Number(r.fiche));
      a.autres.add(Number(r[autreColonne]));
      const valide = texte(r.statut) === "validé";
      a.rapporte = { nombre: a.autres.size, sigle: valide || a.rapporte?.sigle === "V" ? "V" : "L" };
    }
    // Les liens « en traite ».
    for (const r of await lignes(conn, "SELECT bibliography_id, provenance FROM bibliography_entity_links WHERE entity_type = ? AND entity_id = ?", [
      o.type === "plante" ? "plant" : "molecule",
      o.id,
    ])) {
      const sigle = lireProvenance(r.provenance);
      if (sigle === "P" || sigle === "N" || sigle === "D") continue; // un lien proposé n'apporte rien ici
      article(Number(r.bibliography_id)).traite = sigle;
    }
    for (const f of fiches) parArticle.delete(f);
    if (!parArticle.size) return { page, parPage: APPORTS_PAR_PAGE, total: 0, comptes: { apporte: 0, traite: 0, herite: 0 }, articles: [] };

    // Les années (pour l'ordre) ; une fiche absente de la bibliographie n'est pas montrée.
    const annees = new Map<number, number | null>();
    for (const r of await lignes(conn, "SELECT id, year FROM bibliography_entries WHERE id IN (?)", [[...parArticle.keys()]]))
      annees.set(Number(r.id), r.year === null || r.year === undefined ? null : Number(r.year));
    const ranges = rangerApports([...parArticle.values()].filter(a => annees.has(a.id)).map(a => ({ ...a, annee: annees.get(a.id) ?? null })));
    const comptes: Record<BlocDApport, number> = { apporte: 0, traite: 0, herite: 0 };
    for (const a of ranges) comptes[a.bloc]++;
    const choisis = ranges.slice((page - 1) * APPORTS_PAR_PAGE, page * APPORTS_PAR_PAGE);
    if (!choisis.length) return { page, parPage: APPORTS_PAR_PAGE, total: ranges.length, comptes, articles: [] };

    // Les détails de la page : la référence courte, les noms rapportés.
    const refs = new Map<number, Ligne>();
    for (const r of await lignes(conn, "SELECT id, title, authors, year, journal FROM bibliography_entries WHERE id IN (?)", [choisis.map(a => a.id)])) refs.set(Number(r.id), r);
    const idsAutres = [...new Set(choisis.flatMap(a => [...a.autres]))];
    const noms = new Map<number, string>();
    if (idsAutres.length) {
      const sql = o.type === "plante" ? "SELECT id, name AS nom FROM molecules WHERE id IN (?)" : "SELECT id, COALESCE(NULLIF(name, ''), latin_name) AS nom FROM plants WHERE id IN (?)";
      for (const r of await lignes(conn, sql, [idsAutres])) noms.set(Number(r.id), texte(r.nom));
    }
    const typeAutre = o.type === "plante" ? "molécule" : "plante";
    const articles: ArticleQuiApporte[] = choisis.map(a => {
      const ref = refs.get(a.id);
      const resume = a.rapporte ? resumerRapport([...a.autres].map(id => ({ id, nom: noms.get(id) || `${typeAutre} ${id}` })), typeAutre) : null;
      return {
        id: a.id,
        titre: texte(ref?.title),
        auteurs: troisAuteurs(ref?.authors),
        annee: a.annee,
        revue: texte(ref?.journal) || null,
        adresse: `/articles/${a.id}`,
        bloc: a.bloc,
        rapporte:
          a.rapporte && resume
            ? { nombre: a.rapporte.nombre, sigle: a.rapporte.sigle, entites: resume.entites, autres: resume.autres, adresseSuite: adresseDeLaSuite(a.id, o.type, o.id) }
            : null,
        traite: a.traite ? { sigle: a.traite } : null,
      };
    });
    return { page, parPage: APPORTS_PAR_PAGE, total: ranges.length, comptes, articles };
  });
}
