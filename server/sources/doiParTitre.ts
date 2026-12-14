/**
 * Lot L2, suite 2 (12.12) : retrouver le DOI d'une fiche par son titre.
 *
 * Pour chaque fiche créée par l'import (entrees_notion.creee_par_import = 1),
 * encore masquée et sans DOI, une recherche OpenAlex par le client
 * (server/_core/openalex.ts, accès réservé) :
 *   - sur le titre nettoyé (nettoyerTitre : parenthèse finale « (Auteur,
 *     année) », mentions « [titre provisoire…] », crochets) ;
 *   - filtrée par l'année si la fiche en a une (année ± 1) ;
 *   - 5 résultats gardés au plus.
 * Chaque résultat est classé (classerResultat) : « probable » si le titre
 * concorde (titresConcordants, la règle du pilote) et si l'année est à ± 1 ;
 * « à relire » sinon. Le premier auteur de la fiche, s'il y en a un, est
 * cherché parmi les auteurs d'OpenAlex : l'indice le dit, et il range les
 * candidats d'une même classe.
 *
 * Rien n'est écrit sur la fiche. Chaque résultat devient une ligne de
 * rapprochements_proposes (champ « doi », cible = le DOI, méthode
 * « openalex-titre »), toujours « Candidate », confiance vide. Une recherche
 * sans résultat laisse une ligne « Aucun » : elle ne se décide pas, elle dit
 * seulement que la recherche est faite. Chercher deux fois ne refait rien :
 * une fiche qui a déjà ses lignes n'est plus cherchée.
 *
 * La recherche s'arrête dès que le budget du jour d'OpenAlex passe sous le
 * seuil que le client garde aux pages publiques (OPENALEX_PUBLIC_MIN_BUDGET_USD),
 * ou dès que le client refuse (budget épuisé, OpenAlex injoignable).
 *
 * Accepter un candidat archive la ligne d'entrees_notion et celle de
 * bibliography_entries (archive_valeurs), puis donne le DOI à la fiche. Le
 * titre reste celui de Ted ; celui d'OpenAlex va dans
 * entrees_notion.titre_openalex. Seulement pour une fiche créée par l'import,
 * un seul candidat accepté par fiche. La fiche reste masquée : elle passe
 * ensuite par « Publier les fiches dont le DOI est vérifié ».
 *
 * Un DOI déjà porté par une autre fiche (suite du 14.12 ; le plus souvent une
 * fiche « l3-… » que la méthode A du lot L3 a créée pour le même article) :
 * la liste dit le doublon (porteurDuDoi), accepter est refusé, et « Relier à
 * la fiche existante » (relierAFicheExistante) réunit les deux. La ligne
 * d'entrees_notion de Ted et ses liens (documents, énoncés) passent à la fiche
 * existante, archivés d'abord ; la fiche existante n'est jamais réécrite et
 * reste publique. La fiche créée par l'import reste masquée, sans DOI, avec
 * une note « Réunie avec la fiche n° X … » et une ligne d'entrees_notion qui
 * la garde masquée (rapprochee_par « réunie »). Un réimport du paquet suit la
 * réunion (planifierEntrees, « réunion »).
 */
import type { PoolConnection, ResultSetHeader } from "mysql2/promise";
import { getOpenAlexClient, normalizeDoi, type OpenAlexClient, type OpenAlexMeter, type OpenAlexWork, type OpenAlexWorksParams } from "../_core/openalex";
import { normaliser } from "../bibliographie/dictionnaire";
import { retirerParentheseAuteurAnnee, titresConcordants } from "../bibliographie/pilote";
import { sqlInt } from "../db/sqlInt";
import { archiverLigne } from "./import";

export const METHODE_DOI_TITRE = "openalex-titre";
export const ORIGINE_DOI_TITRE = "administration : DOI par le titre";
/** Coût d'une recherche d'après la documentation d'OpenAlex (une recherche : 10 crédits de 0,0001 $). */
export const COUT_RECHERCHE_USD = 0.001;
export const RESULTATS_PAR_FICHE = 5;
/** Au plus tant de fiches par appel : la page relance jusqu'au bout, et chaque appel reste court. */
export const FICHES_PAR_APPEL = 20;
export const CHAMPS_RECHERCHE = ["id", "doi", "title", "display_name", "publication_year", "authorships"] as const;
/** La ligne qui note une recherche sans résultat. */
export const AUCUN_RESULTAT = { cibleType: "Aucun", cibleCle: "aucun-resultat" } as const;
export const CLASSES = ["probable", "à relire"] as const;
export type Classe = (typeof CLASSES)[number];

type Ligne = Record<string, any>;

async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  const [rows] = await conn.query(sql, params);
  return rows as Ligne[];
}

// ── Le titre et les auteurs ──────────────────────────────────────────────────

/** Une mention entre crochets qui n'appartient pas au titre : « [titre provisoire…] », « [à vérifier] », « [sic] ». */
const MENTION_ENTRE_CROCHETS = /\[\s*(?:titre|provisoire|à vérifier|a verifier|à confirmer|a confirmer|sic|\?)[^\]]*\]/giu;

/** Le titre tel qu'on le cherche : parenthèse finale « (Auteur, année) », mentions entre crochets et crochets retirés. */
export function nettoyerTitre(titre: string | null | undefined): string {
  let t = String(titre ?? "").replace(/\s+/g, " ").trim();
  t = t.replace(MENTION_ENTRE_CROCHETS, " ");
  t = t.replace(/[[\]]/g, " ").replace(/\s+/g, " ").trim();
  const bords = (x: string) => x.replace(/^[\s\-–—:;,.]+|[\s\-–—:;,]+$/gu, "").trim();
  return bords(retirerParentheseAuteurAnnee(bords(t)));
}

/** Le texte envoyé à OpenAlex : sans ponctuation ni opérateurs (AND, OR, NOT en capitales y sont des opérateurs). */
export function texteDeRecherche(titre: string): string {
  return titre
    .replace(/[^\p{L}\p{N}'’\- ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .slice(0, 300);
}

/** Le nom du premier auteur d'une liste écrite à la main (« Kaiser, R.; Dupont A. », « R. Kaiser and … »). */
export function nomDuPremierAuteur(auteurs: string | null | undefined): string | null {
  const premier = String(auteurs ?? "")
    .replace(/^\s*\[|\]\s*$/g, "")
    .split(/;|\n|\s+(?:and|et|&)\s+|\s*&\s*/i)[0]
    ?.replace(/["“”]/g, "")
    .trim();
  if (!premier) return null;
  // « de la Fontaine, J. » : tout ce qui précède la virgule est le nom.
  if (premier.includes(",")) return premier.split(",")[0].trim() || null;
  const mots = premier.split(/\s+/).filter(m => normaliser(m).replace(/ /g, "").length > 2);
  if (!mots.length) return null;
  // « Kaiser R. » : le nom est le mot le plus long ; « R. Kaiser » aussi.
  return mots.reduce((a, b) => (normaliser(b).length > normaliser(a).length ? b : a));
}

function auteursDe(work: OpenAlexWork): string[] {
  return (work.authorships ?? []).map(a => a?.author?.display_name?.trim() ?? "").filter(Boolean);
}

/** « titre · année · premiers auteurs » : le titre est coupé au besoin, l'année et les auteurs restent. */
export function libelleDe(work: OpenAlexWork): string {
  const titre = (work.title ?? work.display_name ?? "").replace(/\s+/g, " ").trim() || "(sans titre)";
  const annee = typeof work.publication_year === "number" ? String(work.publication_year) : "année inconnue";
  const tous = auteursDe(work);
  const auteurs = tous.length ? `${tous.slice(0, 3).join(", ")}${tous.length > 3 ? " et al." : ""}` : "auteurs inconnus";
  const suite = ` · ${annee} · ${auteurs}`.slice(0, 200);
  const place = 500 - suite.length;
  return `${titre.length > place ? `${titre.slice(0, place - 1)}…` : titre}${suite}`;
}

/** Relit un libellé : le titre et l'année d'OpenAlex (coupés de la droite, un titre peut porter « · »). */
export function lireLibelle(libelle: string | null | undefined): { titre: string; annee: number | null } {
  const parts = String(libelle ?? "").split(" · ");
  if (parts.length < 3) return { titre: String(libelle ?? "").trim(), annee: null };
  const annee = Number(parts[parts.length - 2]);
  return { titre: parts.slice(0, -2).join(" · ").trim(), annee: Number.isInteger(annee) ? annee : null };
}

/** La demande envoyée à OpenAlex pour une fiche : titre nettoyé, année ± 1, 5 résultats. null si le titre est vide. */
export function demandeDeRecherche(fiche: { titre: string; annee: number | null }): OpenAlexWorksParams | null {
  const texte = texteDeRecherche(nettoyerTitre(fiche.titre));
  if (!texte) return null;
  return {
    search: texte,
    filter: fiche.annee != null ? `publication_year:${fiche.annee - 1}-${fiche.annee + 1}` : undefined,
    perPage: RESULTATS_PAR_FICHE,
    select: CHAMPS_RECHERCHE,
  };
}

// ── Classer un résultat ──────────────────────────────────────────────────────

export type Classement = {
  classe: Classe;
  titreConcordant: boolean;
  ecartAnnee: number | null;
  /** null : la fiche n'a pas d'auteur. */
  auteurRetrouve: boolean | null;
  indice: string;
  /** Plus petit = plus probable : pour ranger les candidats d'une fiche. */
  rang: number;
};

export function classerResultat(
  fiche: { titre: string; annee: number | null; auteurs: string | null },
  work: OpenAlexWork,
  position: { rang: number; sur: number }
): Classement {
  const titreOpenAlex = work.title ?? work.display_name ?? "";
  const titreConcordant = titresConcordants(nettoyerTitre(fiche.titre), titreOpenAlex);
  const anneeOpenAlex = typeof work.publication_year === "number" ? work.publication_year : null;
  const ecartAnnee = fiche.annee != null && anneeOpenAlex != null ? Math.abs(anneeOpenAlex - fiche.annee) : null;
  const nom = nomDuPremierAuteur(fiche.auteurs);
  let auteurRetrouve: boolean | null = null;
  if (nom) {
    const cherche = normaliser(nom);
    auteurRetrouve = auteursDe(work).some(a => ` ${normaliser(a)} `.includes(` ${cherche} `));
  }
  const classe: Classe = titreConcordant && ecartAnnee !== null && ecartAnnee <= 1 ? "probable" : "à relire";
  const morceaux = [
    classe,
    titreConcordant ? "titre concordant" : "titre différent",
    fiche.annee == null
      ? "la fiche n'a pas d'année"
      : anneeOpenAlex == null
        ? "OpenAlex ne donne pas d'année"
        : `année ${anneeOpenAlex} (écart ${ecartAnnee})`,
    nom == null ? "la fiche n'a pas d'auteur" : `premier auteur « ${nom} » ${auteurRetrouve ? "retrouvé" : "absent"}`,
    `rang OpenAlex ${position.rang} sur ${position.sur}`,
  ];
  const rang =
    (classe === "probable" ? 0 : 10_000) +
    (titreConcordant ? 0 : 5_000) +
    (auteurRetrouve === false ? 2_000 : 0) +
    Math.min(ecartAnnee ?? 50, 50) * 10 +
    position.rang;
  return { classe, titreConcordant, ecartAnnee, auteurRetrouve, indice: morceaux.join(" · "), rang };
}

// ── Les fiches à chercher ────────────────────────────────────────────────────

const FICHES_SANS_DOI = `FROM entrees_notion n JOIN bibliography_entries b ON b.id = n.bibliography_entry_id
  WHERE n.creee_par_import = 1 AND n.publique = 0 AND (b.doi IS NULL OR b.doi = '')`;
const DEJA_CHERCHEE = `EXISTS (SELECT 1 FROM rapprochements_proposes r
  WHERE r.objet_table = 'bibliography_entries' AND r.objet_id = b.id AND r.champ = 'doi' AND r.methode = '${METHODE_DOI_TITRE}')`;

/** Ce que coûterait la recherche, avant de la lancer. N'écrit rien, n'appelle pas OpenAlex. */
export async function estimationDoiParTitre(conn: PoolConnection, openalex: Pick<OpenAlexClient, "status"> = getOpenAlexClient()) {
  const [c] = await lignes(
    conn,
    `SELECT COUNT(*) AS sans_doi, COALESCE(SUM(${DEJA_CHERCHEE}), 0) AS cherchees,
            COALESCE(SUM(CASE WHEN TRIM(COALESCE(b.title, '')) = '' THEN 1 ELSE 0 END), 0) AS sans_titre
       ${FICHES_SANS_DOI}`
  );
  const aChercher = Number(c.sans_doi) - Number(c.cherchees);
  const statut = openalex.status();
  return {
    fichesSansDoi: Number(c.sans_doi),
    dejaCherchees: Number(c.cherchees),
    aChercher,
    coutParRechercheUsd: COUT_RECHERCHE_USD,
    coutEstimeUsd: Math.round(aChercher * COUT_RECHERCHE_USD * 1e6) / 1e6,
    budget: statut.budget ? { restantUsd: statut.budget.remainingUsd, limiteUsd: statut.budget.limitUsd } : null,
    seuilBasUsd: statut.publicMinBudgetUsd,
    clePresente: statut.keyPresent,
  };
}

export type ResultatRecherche = {
  cherchees: number;
  avecResultats: number;
  sansResultat: number;
  nouvelles: number;
  probables: number;
  restantes: number;
  appelsOpenAlex: number;
  coutOpenAlexUsd: number;
  /** Vide si la recherche a fait ce qu'elle devait ; sinon, pourquoi elle s'est arrêtée. */
  arret: string;
};

type OptionsRecherche = {
  openalex?: Pick<OpenAlexClient, "searchWorks" | "status">;
  /** Au plus tant de fiches par appel (FICHES_PAR_APPEL par défaut). */
  limite?: number;
  /** Limiter à ces fiches (les tests) ; sinon toutes les fiches masquées sans DOI. */
  ids?: number[];
};

/** Cherche les fiches pas encore cherchées et écrit les candidats « Candidate ». Rien n'est écrit sur la fiche. */
export async function chercherDoiParTitre(conn: PoolConnection, options: OptionsRecherche = {}): Promise<ResultatRecherche> {
  const openalex = options.openalex ?? getOpenAlexClient();
  const limite = sqlInt(options.limite ?? FICHES_PAR_APPEL, { min: 1, max: 100 });
  const meter: OpenAlexMeter = { calls: 0, costUsd: 0, maxCalls: limite };
  const ids = options.ids;
  if (ids && !ids.length) throw new Error("Aucune fiche à chercher.");
  const parmi = ids ? " AND b.id IN (?)" : "";
  const fiches = await lignes(
    conn,
    `SELECT b.id, b.title, b.year, b.authors ${FICHES_SANS_DOI} AND NOT ${DEJA_CHERCHEE}${parmi} ORDER BY b.id LIMIT ${limite}`,
    ids ? [ids] : []
  );
  const r: ResultatRecherche = {
    cherchees: 0,
    avecResultats: 0,
    sansResultat: 0,
    nouvelles: 0,
    probables: 0,
    restantes: 0,
    appelsOpenAlex: 0,
    coutOpenAlexUsd: 0,
    arret: "",
  };
  for (const f of fiches) {
    const statut = openalex.status();
    if (statut.budget && statut.budget.remainingUsd < statut.publicMinBudgetUsd) {
      r.arret = `Budget OpenAlex du jour bas (${statut.budget.remainingUsd} $ restants, seuil ${statut.publicMinBudgetUsd} $) : la recherche s'arrête et reprendra après minuit (UTC).`;
      break;
    }
    const fiche = { titre: String(f.title ?? ""), annee: f.year == null ? null : Number(f.year), auteurs: (f.authors as string | null) ?? null };
    const demande = demandeDeRecherche(fiche);
    const texte = demande?.search ?? "";
    let works: OpenAlexWork[] = [];
    if (demande) {
      try {
        const reponse = await openalex.searchWorks(demande, { access: "reserved", meter });
        works = (reponse.data.results ?? []).filter(w => normalizeDoi(w.doi ?? w.ids?.doi)).slice(0, RESULTATS_PAR_FICHE);
      } catch (cause) {
        r.arret = `Recherche arrêtée : ${(cause instanceof Error ? cause.message : "OpenAlex ne répond pas").replace(/\.+$/, "")}.`;
        break;
      }
    }
    r.cherchees += 1;
    const classes = works
      .map((w, i) => ({ w, c: classerResultat(fiche, w, { rang: i + 1, sur: works.length }) }))
      .sort((a, b) => a.c.rang - b.c.rang);
    if (!classes.length) {
      r.sansResultat += 1;
      const pourquoi = texte
        ? `aucun résultat avec un DOI pour « ${texte} »${fiche.annee != null ? ` (années ${fiche.annee - 1} à ${fiche.annee + 1})` : ""}`
        : "titre vide : rien à chercher";
      const [ins] = await conn.query<ResultSetHeader>(
        `INSERT IGNORE INTO rapprochements_proposes (objet_table, objet_id, champ, cible_type, cible_cle, cible_libelle, methode, indice)
         VALUES ('bibliography_entries', ?, 'doi', ?, ?, ?, ?, ?)`,
        [f.id, AUCUN_RESULTAT.cibleType, AUCUN_RESULTAT.cibleCle, `Recherche faite : ${pourquoi}`.slice(0, 500), METHODE_DOI_TITRE, pourquoi]
      );
      r.nouvelles += ins.affectedRows;
      continue;
    }
    r.avecResultats += 1;
    for (const { w, c } of classes) {
      const doi = normalizeDoi(w.doi ?? w.ids?.doi)!;
      const [ins] = await conn.query<ResultSetHeader>(
        `INSERT IGNORE INTO rapprochements_proposes (objet_table, objet_id, champ, cible_type, cible_cle, cible_libelle, methode, indice)
         VALUES ('bibliography_entries', ?, 'doi', 'DOI', ?, ?, ?, ?)`,
        [f.id, doi.slice(0, 191), libelleDe(w), METHODE_DOI_TITRE, c.indice]
      );
      r.nouvelles += ins.affectedRows;
      if (c.classe === "probable") r.probables += 1;
    }
  }
  const [{ n }] = await lignes(conn, `SELECT COUNT(*) AS n ${FICHES_SANS_DOI} AND NOT ${DEJA_CHERCHEE}${parmi}`, ids ? [ids] : []);
  r.restantes = Number(n);
  r.appelsOpenAlex = meter.calls;
  r.coutOpenAlexUsd = meter.costUsd;
  return r;
}

// ── Lire les candidats, fiche par fiche ──────────────────────────────────────

export type FiltresCandidatsDoi = {
  /** « a_decider » : aucun candidat accepté ; « acceptee » : un candidat accepté ; « sans_resultat ». */
  etat?: "a_decider" | "acceptee" | "sans_resultat";
  q?: string;
  limite?: number;
  decalage?: number;
};

export async function listeCandidatsDoi(conn: PoolConnection, f: FiltresCandidatsDoi) {
  const conditions = [
    "n.creee_par_import = 1",
    `EXISTS (SELECT 1 FROM rapprochements_proposes r WHERE r.objet_table = 'bibliography_entries' AND r.objet_id = b.id AND r.champ = 'doi' AND r.methode = '${METHODE_DOI_TITRE}')`,
  ];
  const params: unknown[] = [];
  const accepte = `EXISTS (SELECT 1 FROM rapprochements_proposes r WHERE r.objet_table = 'bibliography_entries' AND r.objet_id = b.id AND r.champ = 'doi' AND r.methode = '${METHODE_DOI_TITRE}' AND r.statut = 'Acceptée')`;
  const sansResultat = `EXISTS (SELECT 1 FROM rapprochements_proposes r WHERE r.objet_table = 'bibliography_entries' AND r.objet_id = b.id AND r.champ = 'doi' AND r.methode = '${METHODE_DOI_TITRE}' AND r.cible_type = '${AUCUN_RESULTAT.cibleType}')`;
  if (f.etat === "acceptee") conditions.push(accepte);
  if (f.etat === "a_decider") conditions.push(`NOT ${accepte}`, `NOT ${sansResultat}`);
  if (f.etat === "sans_resultat") conditions.push(sansResultat);
  if (f.q) {
    conditions.push("(b.title LIKE ? OR b.entry_key LIKE ? OR n.cle_paquet = ?)");
    params.push(`%${f.q}%`, `%${f.q}%`, f.q);
  }
  const from = `FROM entrees_notion n JOIN bibliography_entries b ON b.id = n.bibliography_entry_id WHERE ${conditions.join(" AND ")}`;
  const limite = sqlInt(f.limite ?? 50, { min: 1, max: 200 });
  const decalage = sqlInt(f.decalage ?? 0, { min: 0, max: 1_000_000 });
  const [{ total }] = await lignes(conn, `SELECT COUNT(*) AS total ${from}`, params);
  const fiches = await lignes(
    conn,
    `SELECT b.id, b.entry_key, b.title, b.year, b.authors, b.doi, n.cle_paquet, n.publique, n.titre_openalex, n.rapprochee_par
       ${from} ORDER BY b.title, b.id LIMIT ${limite} OFFSET ${decalage}`,
    params
  );
  const ids = fiches.map(x => Number(x.id));
  const candidats = ids.length
    ? await lignes(
        conn,
        `SELECT * FROM rapprochements_proposes
          WHERE objet_table = 'bibliography_entries' AND champ = 'doi' AND methode = ? AND objet_id IN (?)
          ORDER BY objet_id, (statut = 'Acceptée') DESC, (indice LIKE 'probable%') DESC, id`,
        [METHODE_DOI_TITRE, ids]
      )
    : [];
  const porteurs = await porteursDesDoi(
    conn,
    candidats.filter(c => c.cible_type === "DOI").map(c => String(c.cible_cle).toLowerCase())
  );
  const porteurDe = (doi: string | null, ficheId: number) => {
    if (!doi) return null;
    return (porteurs.get(doi.toLowerCase()) ?? []).find(p => p.id !== ficheId) ?? null;
  };
  return {
    total: Number(total),
    fiches: fiches.map(x => ({
      id: Number(x.id),
      entryKey: x.entry_key as string,
      titre: x.title as string,
      annee: x.year == null ? null : Number(x.year),
      auteurs: x.authors as string | null,
      doi: (x.doi as string | null) || null,
      clePaquet: x.cle_paquet as string | null,
      masquee: !Number(x.publique),
      /** Réunie avec une fiche existante qui porte le même DOI : la ligne de Ted est passée à celle-ci. */
      reunie: x.rapprochee_par === RAPPROCHEE_PAR_REUNIE,
      titreOpenAlex: x.titre_openalex as string | null,
      candidats: candidats
        .filter(c => Number(c.objet_id) === Number(x.id))
        .map(c => ({
          id: Number(c.id),
          aucunResultat: c.cible_type === AUCUN_RESULTAT.cibleType,
          doi: c.cible_type === "DOI" ? (c.cible_cle as string) : null,
          libelle: c.cible_libelle as string | null,
          classe: (String(c.indice ?? "").startsWith("probable") ? "probable" : "à relire") as Classe,
          indice: c.indice as string | null,
          statut: c.statut as string,
          justification: c.justification as string | null,
          decideLe: (c.decide_le ?? null) as Date | null,
          creeLe: c.cree_le as Date,
          /** Une autre fiche porte déjà ce DOI : « Relier à la fiche existante » plutôt qu'accepter. */
          porteur: porteurDe(c.cible_type === "DOI" ? String(c.cible_cle) : null, Number(x.id)),
        })),
    })),
  };
}

// ── Un DOI déjà porté par une autre fiche ────────────────────────────────────

export const RAPPROCHEE_PAR_REUNION = "réunion";
export const RAPPROCHEE_PAR_REUNIE = "réunie";
export const ORIGINE_L3 = "méthode A du lot L3 (LOTUS)";

export type PorteurDuDoi = {
  id: number;
  entryKey: string;
  titre: string;
  /** Qui a créé la fiche, en clair. */
  origine: string;
  /** La clé de l'Entrée de Ted déjà reliée à cette fiche (relier est alors refusé), ou null. */
  relieeA: string | null;
};

/** Les fiches qui portent chacun de ces DOI (en minuscules), avec leur origine. */
export async function porteursDesDoi(conn: PoolConnection, dois: string[]): Promise<Map<string, PorteurDuDoi[]>> {
  const uniques = Array.from(new Set(dois.filter(Boolean)));
  const resultat = new Map<string, PorteurDuDoi[]>();
  if (!uniques.length) return resultat;
  const fiches = await lignes(
    conn,
    `SELECT b.id, b.entry_key, b.title, LOWER(b.doi) AS doi, n.cle_paquet, n.creee_par_import, n.rapprochee_par
       FROM bibliography_entries b LEFT JOIN entrees_notion n ON n.bibliography_entry_id = b.id
      WHERE LOWER(b.doi) IN (?) ORDER BY b.id`,
    [uniques]
  );
  let fichesL3 = new Set<number>();
  if (fiches.length) {
    try {
      const l3 = await lignes(conn, "SELECT bibliography_entry_id AS id FROM litterature_fiches WHERE bibliography_entry_id IN (?)", [
        fiches.map(f => Number(f.id)),
      ]);
      fichesL3 = new Set(l3.map(f => Number(f.id)));
    } catch {
      // Sans la table du lot L3 (migration pas appliquée) : la clé « l3-… » suffit.
    }
  }
  for (const f of fiches) {
    const id = Number(f.id);
    const entryKey = String(f.entry_key ?? "");
    const aUneLigne = f.creee_par_import != null;
    const origine =
      fichesL3.has(id) || entryKey.startsWith("l3-")
        ? ORIGINE_L3
        : aUneLigne && Number(f.creee_par_import)
          ? "import des sources de Ted"
          : aUneLigne
            ? "déjà en base, reliée à une Entrée de Ted"
            : "déjà en base";
    const porteur: PorteurDuDoi = {
      id,
      entryKey,
      titre: String(f.title ?? ""),
      origine,
      relieeA: aUneLigne ? ((f.cle_paquet as string | null) ?? "(sans clé)") : null,
    };
    resultat.set(String(f.doi), [...(resultat.get(String(f.doi)) ?? []), porteur]);
  }
  return resultat;
}

// ── Accepter ou rejeter ──────────────────────────────────────────────────────

export class ConflitDoi extends Error {}

/**
 * Accepte ou rejette un candidat. Accepter : archive la ligne d'entrees_notion
 * et celle de bibliography_entries, puis donne le DOI à la fiche et le titre
 * d'OpenAlex à entrees_notion.titre_openalex. Rejeter un candidat accepté
 * remet la fiche comme avant (sans DOI), si elle est encore masquée.
 * Rend false si le candidat n'existe pas.
 */
export async function deciderDoi(
  conn: PoolConnection,
  id: number,
  d: { decision: "Acceptée" | "Rejetée"; justification: string },
  userId: number | null
): Promise<boolean> {
  await conn.beginTransaction();
  try {
    const [r] = await lignes(
      conn,
      "SELECT * FROM rapprochements_proposes WHERE id = ? AND objet_table = 'bibliography_entries' AND champ = 'doi' AND methode = ? FOR UPDATE",
      [id, METHODE_DOI_TITRE]
    );
    if (!r) {
      await conn.rollback();
      return false;
    }
    if (r.cible_type !== "DOI") throw new ConflitDoi("Cette ligne note une recherche sans résultat : il n'y a rien à décider.");
    if (r.statut === d.decision) {
      await conn.rollback();
      return true;
    }
    const [fiche] = await lignes(
      conn,
      `SELECT b.id AS fiche_id, b.doi, b.entry_key, n.id AS notion_id, n.creee_par_import, n.publique
         FROM bibliography_entries b JOIN entrees_notion n ON n.bibliography_entry_id = b.id
        WHERE b.id = ? FOR UPDATE`,
      [r.objet_id]
    );
    if (!fiche || !Number(fiche.creee_par_import)) {
      throw new ConflitDoi("Cette fiche existait avant l'import : elle n'est jamais réécrite.");
    }
    const compte = userId ? ` (compte ${userId})` : "";
    const doi = String(r.cible_cle);

    if (d.decision === "Acceptée") {
      const [autre] = await lignes(
        conn,
        "SELECT id FROM rapprochements_proposes WHERE objet_table = 'bibliography_entries' AND objet_id = ? AND champ = 'doi' AND statut = 'Acceptée' AND id <> ?",
        [r.objet_id, id]
      );
      if (autre) throw new ConflitDoi(`Cette fiche a déjà un DOI accepté (proposition n° ${autre.id}) : le rejeter d'abord.`);
      if (fiche.doi) throw new ConflitDoi(`Cette fiche a déjà un DOI (${fiche.doi}) : rien à accepter.`);
      if (doi.length > 100) throw new ConflitDoi("Ce DOI a plus de 100 caractères : la fiche ne peut pas le recevoir.");
      const porteur = ((await porteursDesDoi(conn, [doi.toLowerCase()])).get(doi.toLowerCase()) ?? []).find(p => p.id !== Number(r.objet_id));
      if (porteur) {
        const suite = porteur.relieeA
          ? ` Elle est déjà reliée à l'Entrée ${porteur.relieeA} : à régler à la main.`
          : ` Pour ne pas garder l'article en double : « Relier à la fiche existante n° ${porteur.id} ».`;
        throw new ConflitDoi(
          `Ce DOI est déjà celui de la fiche n° ${porteur.id} (${porteur.origine}) : les deux fiches disent sans doute le même article.${suite}`
        );
      }
      const { titre, annee } = lireLibelle(r.cible_libelle);
      const raison = `rapprochement DOI n° ${id} accepté : ${doi}${compte}`;
      await archiverLigne(conn, "rapprochements_proposes", id, `décision : ${r.statut} → Acceptée — ${d.justification}${compte}`, ORIGINE_DOI_TITRE, null);
      await archiverLigne(conn, "entrees_notion", Number(fiche.notion_id), raison, ORIGINE_DOI_TITRE, null, fiche.entry_key);
      await archiverLigne(conn, "bibliography_entries", Number(fiche.fiche_id), raison, ORIGINE_DOI_TITRE, null, fiche.entry_key);
      await conn.query("UPDATE bibliography_entries SET doi = ? WHERE id = ?", [doi, fiche.fiche_id]);
      await conn.query("UPDATE entrees_notion SET titre_openalex = ?, annee_openalex = ? WHERE id = ?", [titre.slice(0, 1000) || null, annee, fiche.notion_id]);
    } else {
      if (r.statut === "Acceptée" && String(r.justification ?? "").startsWith(DEBUT_JUSTIFICATION_REUNION)) {
        throw new ConflitDoi(
          "Cette fiche a été réunie avec une fiche existante : la réunion ne se défait pas ici (les valeurs d'avant sont dans archive_valeurs)."
        );
      }
      const annuler = r.statut === "Acceptée" && String(fiche.doi ?? "").toLowerCase() === doi;
      if (annuler && Number(fiche.publique)) {
        throw new ConflitDoi("Cette fiche est publiée avec ce DOI : la masquer d'abord, puis rejeter le DOI.");
      }
      await archiverLigne(conn, "rapprochements_proposes", id, `décision : ${r.statut} → Rejetée — ${d.justification}${compte}`, ORIGINE_DOI_TITRE, null);
      if (annuler) {
        // La fiche revient comme avant l'acceptation : les valeurs archivées à ce moment-là.
        const [avant] = await lignes(
          conn,
          "SELECT valeurs FROM archive_valeurs WHERE table_nom = 'entrees_notion' AND ligne_id = ? AND raison LIKE ? ORDER BY id DESC LIMIT 1",
          [fiche.notion_id, `rapprochement DOI n° ${id} accepté%`]
        );
        const valeurs = (typeof avant?.valeurs === "string" ? JSON.parse(avant.valeurs) : avant?.valeurs) ?? {};
        const raison = `rapprochement DOI n° ${id} rejeté après acceptation : DOI retiré${compte}`;
        await archiverLigne(conn, "entrees_notion", Number(fiche.notion_id), raison, ORIGINE_DOI_TITRE, null, fiche.entry_key);
        await archiverLigne(conn, "bibliography_entries", Number(fiche.fiche_id), raison, ORIGINE_DOI_TITRE, null, fiche.entry_key);
        await conn.query("UPDATE bibliography_entries SET doi = NULL WHERE id = ?", [fiche.fiche_id]);
        await conn.query("UPDATE entrees_notion SET titre_openalex = ?, annee_openalex = ? WHERE id = ?", [
          valeurs.titre_openalex ?? null,
          valeurs.annee_openalex ?? null,
          fiche.notion_id,
        ]);
      }
    }
    await conn.query(
      "UPDATE rapprochements_proposes SET statut = ?, justification = ?, decide_le = CURRENT_TIMESTAMP, decide_par = ? WHERE id = ?",
      [d.decision, d.justification, userId, id]
    );
    await conn.commit();
    return true;
  } catch (error) {
    await conn.rollback().catch(() => undefined);
    throw error;
  }
}

// ── Relier à la fiche existante ──────────────────────────────────────────────

export const DEBUT_JUSTIFICATION_REUNION = "Relié à la fiche existante n° ";

/**
 * « Relier à la fiche existante n° X » : le DOI de ce candidat est déjà porté
 * par la fiche X. Dans une seule transaction :
 *   1. archive (archive_valeurs) le candidat, la ligne d'entrees_notion de Ted,
 *      la fiche de l'import et chacun de ses liens vers les documents et les
 *      énoncés ;
 *   2. fait passer à la fiche X la ligne de Ted (creee_par_import 0,
 *      rapprochee_par « réunion », titre d'OpenAlex noté) et ces liens ;
 *   3. garde masquée la fiche de l'import : une ligne d'entrees_notion
 *      (creee_par_import 1, publique 0, rapprochee_par « réunie ») et une note
 *      « Réunie avec la fiche n° X (clé) le … » ;
 *   4. le candidat passe « Acceptée », justification « Relié à la fiche
 *      existante n° X … ».
 * La fiche X n'est jamais réécrite. Refusé si elle est déjà reliée à une
 * Entrée de Ted (deux Entrées pour une fiche : à régler à la main).
 * Rend false si le candidat n'existe pas.
 */
export async function relierAFicheExistante(
  conn: PoolConnection,
  id: number,
  justification: string,
  userId: number | null
): Promise<boolean> {
  await conn.beginTransaction();
  try {
    const [r] = await lignes(
      conn,
      "SELECT * FROM rapprochements_proposes WHERE id = ? AND objet_table = 'bibliography_entries' AND champ = 'doi' AND methode = ? FOR UPDATE",
      [id, METHODE_DOI_TITRE]
    );
    if (!r) {
      await conn.rollback();
      return false;
    }
    if (r.cible_type !== "DOI") throw new ConflitDoi("Cette ligne note une recherche sans résultat : il n'y a rien à relier.");
    if (r.statut === "Acceptée") throw new ConflitDoi("Ce candidat est déjà accepté : rien à relier.");
    const ficheId = Number(r.objet_id);
    const [fiche] = await lignes(
      conn,
      `SELECT b.id AS fiche_id, b.doi, b.entry_key, b.notes, b.title, n.id AS notion_id, n.creee_par_import, n.publique, n.titre
         FROM bibliography_entries b JOIN entrees_notion n ON n.bibliography_entry_id = b.id
        WHERE b.id = ? FOR UPDATE`,
      [ficheId]
    );
    if (!fiche || !Number(fiche.creee_par_import)) {
      throw new ConflitDoi("Cette fiche existait avant l'import : elle n'est jamais réécrite.");
    }
    if (Number(fiche.publique)) throw new ConflitDoi("Cette fiche est publiée : la masquer d'abord, puis la relier.");
    if (fiche.doi) throw new ConflitDoi(`Cette fiche a déjà un DOI (${fiche.doi}) : rien à relier.`);
    const [autre] = await lignes(
      conn,
      "SELECT id FROM rapprochements_proposes WHERE objet_table = 'bibliography_entries' AND objet_id = ? AND champ = 'doi' AND statut = 'Acceptée' AND id <> ?",
      [ficheId, id]
    );
    if (autre) throw new ConflitDoi(`Cette fiche a déjà un DOI accepté (proposition n° ${autre.id}) : le rejeter d'abord.`);

    const doi = String(r.cible_cle).toLowerCase();
    const porteur = ((await porteursDesDoi(conn, [doi])).get(doi) ?? []).find(p => p.id !== ficheId);
    if (!porteur) throw new ConflitDoi("Aucune autre fiche ne porte ce DOI : il n'y a rien à relier, accepter suffit.");
    if (porteur.relieeA) {
      throw new ConflitDoi(
        `La fiche n° ${porteur.id} est déjà reliée à l'Entrée ${porteur.relieeA} : deux Entrées pour une fiche, à régler à la main.`
      );
    }
    // Verrouille la fiche existante : elle ne doit pas recevoir une autre ligne pendant la réunion.
    await lignes(conn, "SELECT id FROM bibliography_entries WHERE id = ? FOR UPDATE", [porteur.id]);

    const compte = userId ? ` (compte ${userId})` : "";
    const jour = new Date().toISOString().slice(0, 10);
    const raison = `réunion (rapprochement DOI n° ${id}) avec la fiche n° ${porteur.id}${compte}`;
    const cle = fiche.entry_key as string;
    const docs = await lignes(conn, "SELECT id FROM document_entree_liens WHERE bibliography_entry_id = ? FOR UPDATE", [ficheId]);
    const enoncesLies = await lignes(conn, "SELECT id FROM enonce_entree_liens WHERE bibliography_entry_id = ? FOR UPDATE", [ficheId]);

    // 1. Archiver d'abord.
    await archiverLigne(conn, "rapprochements_proposes", id, `${raison} — ${justification}`, ORIGINE_DOI_TITRE, null);
    await archiverLigne(conn, "entrees_notion", Number(fiche.notion_id), raison, ORIGINE_DOI_TITRE, null, cle);
    await archiverLigne(conn, "bibliography_entries", ficheId, raison, ORIGINE_DOI_TITRE, null, cle);
    for (const l of docs) await archiverLigne(conn, "document_entree_liens", Number(l.id), raison, ORIGINE_DOI_TITRE, null, cle);
    for (const l of enoncesLies) await archiverLigne(conn, "enonce_entree_liens", Number(l.id), raison, ORIGINE_DOI_TITRE, null, cle);

    // 2. La ligne de Ted et ses liens passent à la fiche existante (qui, elle, n'est pas réécrite).
    const { titre, annee } = lireLibelle(r.cible_libelle);
    await conn.query(
      "UPDATE entrees_notion SET bibliography_entry_id = ?, creee_par_import = 0, rapprochee_par = ?, titre_openalex = ?, annee_openalex = ? WHERE id = ?",
      [porteur.id, RAPPROCHEE_PAR_REUNION, titre.slice(0, 1000) || null, annee, fiche.notion_id]
    );
    await deplacerLiens(conn, "document_entree_liens", ficheId, porteur.id);
    await deplacerLiens(conn, "enonce_entree_liens", ficheId, porteur.id);

    // 3. La fiche de l'import reste masquée, avec une note.
    const note = `Réunie avec la fiche n° ${porteur.id} (${porteur.entryKey}) le ${jour} : même DOI (${doi}).`;
    await conn.query(
      `INSERT INTO entrees_notion (bibliography_entry_id, cle_paquet, methode, creee_par_import, rapprochee_par, titre, a_regarder, publique)
       VALUES (?, NULL, 'Notion (Ted)', 1, ?, ?, ?, 0)`,
      [ficheId, RAPPROCHEE_PAR_REUNIE, fiche.titre ?? fiche.title ?? null, `${note} L'Entrée de Ted et ses liens sont passés à la fiche n° ${porteur.id}.`]
    );
    await conn.query("UPDATE bibliography_entries SET notes = ? WHERE id = ?", [
      fiche.notes ? `${fiche.notes}\n${note}` : note,
      ficheId,
    ]);

    // 4. Le candidat.
    await conn.query(
      "UPDATE rapprochements_proposes SET statut = 'Acceptée', justification = ?, decide_le = CURRENT_TIMESTAMP, decide_par = ? WHERE id = ?",
      [`${DEBUT_JUSTIFICATION_REUNION}${porteur.id} (${porteur.entryKey}) — ${justification}`.slice(0, 2000), userId, id]
    );
    await conn.commit();
    return true;
  } catch (error) {
    await conn.rollback().catch(() => undefined);
    throw error;
  }
}

/** Les liens de Ted passent à la fiche existante. UPDATE IGNORE : un lien qu'elle aurait déjà reste où il est (archivé), sans doublon ni suppression. */
async function deplacerLiens(conn: PoolConnection, table: string, de: number, vers: number) {
  await conn.query(`UPDATE IGNORE \`${table}\` SET bibliography_entry_id = ? WHERE bibliography_entry_id = ?`, [vers, de]);
}
