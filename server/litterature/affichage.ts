/**
 * Lot L3, étape 4 : ce que montre la section « Littérature » d'une fiche plante, molécule ou axe.
 *
 * Trois parties, chacune paginée (20 liens par page) :
 * - « Rapporté dans » (méthode A) : le couple plante–molécule et l'article de la référence LOTUS ;
 * - « Articles repérés automatiquement » (méthodes B et C) : l'article mentionne l'entité ; une
 *   phrase au plus de l'extrait, avec la référence et le lien ; le résumé entier seulement si
 *   l'article est sous licence libre (CC BY, CC BY-SA, CC0, domaine public) ;
 * - « Suggestions » (méthode E), sur un axe.
 * Seuls les liens automatiques ou validés sont montrés. Les fiches masquées (lot L2) restent hors
 * de toute réponse. Sans les tables du lot L3 (migration pas encore appliquée), tout est vide.
 */
import { withMysqlConnection } from "../db/mysqlPool";
import { etHorsMasqueesMysql, idsDesFichesMasquees } from "../db/fichesMasquees";
import { sqlInt } from "../db/sqlInt";
import { decouperEnPhrases } from "../bibliographie/dictionnaire";
import { normalizeDoi } from "../_core/openalex";
import { requete, tablesL3Presentes, texte } from "./commun";

export const SECTIONS = ["reperes", "rapporte", "suggestions"] as const;
export type Section = (typeof SECTIONS)[number];
export type TypeAffiche = "plante" | "molecule" | "axe";

export const LIENS_PAR_PAGE = 20;
export const LONGUEUR_MAX_EXTRAIT_PUBLIC = 320;
/** Au-delà, un résumé (même sous licence libre) est coupé : une page reste sous 2 Mo. */
export const LONGUEUR_MAX_RESUME = 20_000;

const LICENCES_LIBRES = /^(cc-by|cc-by-sa|cc0|public-domain|pd|cc-by-4\.0|cc-by-sa-4\.0)$/i;

export function licenceLibre(licence: string | null | undefined): boolean {
  return LICENCES_LIBRES.test(texte(licence));
}

/** La première phrase d'un extrait, coupée à 320 caractères. */
export function unePhrase(extrait: string | null | undefined): string | null {
  const t = texte(extrait).replace(/\s+/g, " ");
  if (!t) return null;
  const premiere = decouperEnPhrases(t)[0] ?? t;
  return premiere.length > LONGUEUR_MAX_EXTRAIT_PUBLIC ? `${premiere.slice(0, LONGUEUR_MAX_EXTRAIT_PUBLIC - 1).trimEnd()}…` : premiere;
}

/** Trois auteurs au plus. Les noms sont séparés par « ; » s'il y en a un (« Nom, P. ; … »), sinon par des virgules (forme d'OpenAlex). */
function auteursCourts(auteurs: string): string | null {
  const separateur = auteurs.includes(";") ? /\s*;\s*/ : /\s*,\s*/;
  const noms = auteurs.split(separateur).filter(n => n && n !== "et al.");
  if (noms.length === 0) return null;
  return noms.length > 3 ? `${noms.slice(0, 3).join(", ")} et al.` : noms.join(", ");
}

export type LienAffiche = {
  id: number;
  methode: string;
  source: string;
  relation: string;
  statut: string;
  date: string;
  extrait: string | null;
  position: string | null;
  /** Pour « Rapporté dans » : l'autre membre du couple. */
  autre: { type: "plante" | "molecule"; id: number; nom: string } | null;
  reference: { ficheId: number; titre: string; auteurs: string | null; annee: number | null; revue: string | null; doi: string | null; url: string | null };
  licence: string | null;
  accesOuvert: boolean | null;
  /** Le résumé entier, seulement sous licence libre. */
  resume: string | null;
  referenceWikidata: string | null;
};

export type LitteratureDeLEntite = {
  section: Section;
  page: number;
  parPage: number;
  total: number;
  comptes: Record<Section, number>;
  liens: LienAffiche[];
};

const VIDE = (section: Section, page: number): LitteratureDeLEntite => ({
  section,
  page,
  parPage: LIENS_PAR_PAGE,
  total: 0,
  comptes: { reperes: 0, rapporte: 0, suggestions: 0 },
  liens: [],
});

/** La condition d'une partie, pour une entité. Les colonnes sont écrites ici, jamais reçues. */
function condition(type: TypeAffiche, section: Section): string | null {
  if (section === "rapporte") {
    if (type === "axe") return null;
    return type === "plante" ? "l.methode = 'A' AND l.plant_id = ?" : "l.methode = 'A' AND l.molecule_id = ?";
  }
  if (section === "suggestions") return type === "axe" ? "l.methode = 'E' AND l.entite_type = 'axe' AND l.entite_id = ?" : null;
  return `l.methode IN ('B', 'C') AND l.entite_type = '${type}' AND l.entite_id = ?`;
}

export async function litteratureDeLEntite(
  demande: { type: TypeAffiche; id: number; section: Section; page: number },
  opts: { tablesPresentes?: () => Promise<boolean> } = {}
): Promise<LitteratureDeLEntite> {
  const { type, id, section } = demande;
  const page = Math.max(1, Math.trunc(demande.page));
  if (!(await (opts.tablesPresentes ?? (() => tablesL3Presentes(["litterature_liens"])))())) return VIDE(section, page);
  const masquees = await idsDesFichesMasquees();
  const hors = etHorsMasqueesMysql("l.bibliography_entry_id", masquees);
  const publics = "l.statut IN ('automatique', 'validé')";

  return withMysqlConnection(async conn => {
    const comptes: Record<Section, number> = { reperes: 0, rapporte: 0, suggestions: 0 };
    for (const s of SECTIONS) {
      const cond = condition(type, s);
      if (!cond) continue;
      const [row] = await requete(conn, `SELECT COUNT(*) AS n FROM litterature_liens l WHERE ${cond} AND ${publics}${hors.clause}`, [id, ...hors.params]);
      comptes[s] = Number(row?.n ?? 0);
    }
    const cond = condition(type, section);
    if (!cond) return { ...VIDE(section, page), comptes };
    const rows = await requete(
      conn,
      `SELECT l.id, l.methode, l.source, l.relation, l.statut, l.cree_le, l.extrait, l.position, l.licence, l.acces_ouvert, l.reference_wikidata,
              l.plant_id, l.molecule_id,
              b.id AS fiche_id, b.title, b.authors, b.year, b.journal, b.doi, b.url, b.abstract
       FROM litterature_liens l JOIN bibliography_entries b ON b.id = l.bibliography_entry_id
       WHERE ${cond} AND ${publics}${hors.clause}
       ORDER BY (l.statut = 'validé') DESC, b.year DESC, l.id DESC
       LIMIT ${sqlInt(LIENS_PAR_PAGE, { min: 1, max: 100 })} OFFSET ${sqlInt((page - 1) * LIENS_PAR_PAGE, { min: 0, max: 1_000_000 })}`,
      [id, ...hors.params]
    );

    // Pour « Rapporté dans » : le nom de l'autre membre du couple.
    const autres = new Map<string, string>();
    if (section === "rapporte" && rows.length) {
      const [autreType, table, colonne] = type === "plante" ? (["molecule", "molecules", "molecule_id"] as const) : (["plante", "plants", "plant_id"] as const);
      const ids = [...new Set(rows.map(r => Number(r[colonne])))];
      const champs = autreType === "plante" ? "id, name, latin_name" : "id, name";
      for (const r of await requete(conn, `SELECT ${champs} FROM ${table} WHERE id IN (${ids.map(() => "?").join(", ")})`, ids)) {
        autres.set(`${autreType}:${r.id}`, autreType === "plante" ? texte(r.latin_name) || texte(r.name) : texte(r.name));
      }
    }

    const liens: LienAffiche[] = rows.map(r => {
      const licence = texte(r.licence) || null;
      const doi = normalizeDoi(texte(r.doi));
      const autre =
        section === "rapporte"
          ? type === "plante"
            ? { type: "molecule" as const, id: Number(r.molecule_id), nom: autres.get(`molecule:${r.molecule_id}`) ?? "" }
            : { type: "plante" as const, id: Number(r.plant_id), nom: autres.get(`plante:${r.plant_id}`) ?? "" }
          : null;
      const resume = licenceLibre(licence) && texte(r.abstract) ? texte(r.abstract).slice(0, LONGUEUR_MAX_RESUME) : null;
      return {
        id: Number(r.id),
        methode: texte(r.methode),
        source: texte(r.source),
        relation: texte(r.relation),
        statut: texte(r.statut),
        date: r.cree_le instanceof Date ? r.cree_le.toISOString().slice(0, 10) : texte(r.cree_le).slice(0, 10),
        extrait: unePhrase(r.extrait as string | null),
        position: texte(r.position) || null,
        autre,
        reference: {
          ficheId: Number(r.fiche_id),
          titre: texte(r.title),
          auteurs: auteursCourts(texte(r.authors)),
          annee: r.year === null || r.year === undefined ? null : Number(r.year),
          revue: texte(r.journal) || null,
          doi,
          url: doi ? `https://doi.org/${doi}` : texte(r.url) || null,
        },
        licence,
        accesOuvert: r.acces_ouvert === null || r.acces_ouvert === undefined ? null : Number(r.acces_ouvert) === 1,
        resume,
        referenceWikidata: texte(r.reference_wikidata) || null,
      };
    });
    return { section, page, parPage: LIENS_PAR_PAGE, total: comptes[section], comptes, liens };
  });
}
