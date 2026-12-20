/**
 * Lot L3, étape 2 : la méthode A en masse (LOTUS par Wikidata).
 *
 * Choix de l'étape 0 (docs/RAPPORT-LOT-L3.md) : Wikidata plante par plante, en file lente — la
 * voie mesurée par Ted (30 sur 30), avec la requête du pilote (server/bibliographie/lotus.ts).
 *
 * Trois temps :
 * 1. « Lire LOTUS » : une requête SPARQL par plante qui a un identifiant Wikidata, deux secondes
 *    entre deux requêtes. Les énoncés rapprochés d'une molécule de la base (par identifiant
 *    Wikidata, puis par InChIKey) sont gardés dans litterature_lotus_enonces ; rien n'est écrit
 *    dans les données du site. Une lecture interrompue se reprend où elle s'est arrêtée.
 * 2. L'aperçu : comptes, exemples, coût estimé. Il n'écrit rien.
 * 3. « Appliquer » : lit les articles absents de la base dans OpenAlex (par lots de 100 DOI), crée
 *    leurs fiches, puis pose un lien « rapporte la présence » par couple et par article. Un couple
 *    absent de plant_molecules y est ajouté, étiqueté LOTUS ; un couple présent n'est pas modifié :
 *    sa référence est le lien. Tout est noté dans le journal du lot.
 */
import type { PoolConnection } from "mysql2/promise";
import { getOpenAlexClient, normalizeDoi, type OpenAlexMeter } from "../_core/openalex";
import { withMysqlConnection } from "../db/mysqlPool";
import { lecteurDuSite, lireReferentiel, type Referentiel } from "../bibliographie/base";
import { enoncesLotus, type Binding } from "../bibliographie/lotus";
import { DELAI_SPARQL_LOTUS_MS, lireTaxonParPages, TAILLE_PAGE_LOTUS } from "./lotusPages";
import { sparqlQuery } from "../utils/sparql";
import {
  CHAMPS_FICHE,
  COUT_LOT_DOI_USD,
  creerLot,
  entier,
  finirLot,
  Journal,
  lireReglages,
  requete,
  texte,
  type LigneJournal,
  type ModeMethode,
} from "./commun";
import { ficheDepuisOpenAlex, indexDesFiches } from "./fiches";
import { lancerEnFond, liberer, noterAvancement, reserver } from "./travaux";
import { sorteDErreurLotus, type SorteDErreurLotus } from "../../shared/lectureLotus";
import { ciblerParTaxon, groupesDeLecture, nomsDesPlantes, type QidSaute } from "./lotusParTaxon";
import { PROVENANCE_DE_L_ECRITURE } from "../../shared/provenance";

export { remplacerCiblesLotus } from "./lotusParTaxon";

export const LIMITE_LOTUS_PAR_PLANTE = 3_000;
export const PAUSE_ENTRE_PLANTES_MS = 2_000;
export const SOURCE_PLANT_MOLECULES = "LOTUS (Wikidata)";

export type OptionsLecture = {
  userId: number | null;
  /** Seulement ces plantes (sinon : toutes celles qui ont un identifiant Wikidata). */
  plantes?: number[];
  /** Énoncés lus au plus par plante (LIMITE_LOTUS_PAR_PLANTE). */
  limite?: number;
  /** Lignes par page (lot L4 : TAILLE_PAGE_LOTUS). */
  taillePage?: number;
  pauseMs?: number;
  sleep?: (ms: number) => Promise<void>;
  lireSparql?: (requete: string) => Promise<Binding[]>;
  referentiel?: Referentiel;
  /** Ne relire que les plantes en erreur de ce lot (« Relire les plantes en erreur »). */
  seulementErreurs?: boolean;
  /** Lot L4 : d'où vient la liste (la note du lot le dit). */
  motif?: "jamais-lus" | "choisies";
};

const dormir = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

async function plantesALire(conn: PoolConnection, seulement?: number[]): Promise<Array<{ id: number; qid: string }>> {
  const filtre = seulement && seulement.length ? ` AND id IN (${seulement.map(() => "?").join(", ")})` : "";
  const rows = await requete(conn, `SELECT id, wikidata_qid FROM plants WHERE wikidata_qid IS NOT NULL AND wikidata_qid <> ''${filtre} ORDER BY id`, seulement ?? []);
  return rows
    .map(row => ({ id: entier(row.id) ?? 0, qid: /Q[1-9]\d*/i.exec(texte(row.wikidata_qid))?.[0].toUpperCase() ?? "" }))
    .filter(p => p.id > 0 && p.qid);
}

// ─── 1. Lire LOTUS ───────────────────────────────────────────────────────────

/** Crée le lot de lecture ; `lireLotus` le remplit. */
export async function preparerLecture(opts: OptionsLecture): Promise<number> {
  return withMysqlConnection(async conn => {
    const plantes = await plantesALire(conn, opts.plantes);
    const lotId = await creerLot(conn, {
      nature: "lotus-lecture",
      methode: "A",
      userId: opts.userId,
      note: opts.plantes?.length
        ? `${opts.motif === "jamais-lus" ? `QID jamais lus (lot L4), ${opts.plantes.length} fiches` : "Plantes choisies"} : ${opts.plantes.join(", ")}`
        : "Toutes les plantes qui ont un identifiant Wikidata",
    });
    await conn.query("UPDATE litterature_lots SET comptes = ? WHERE id = ?", [JSON.stringify({ plantes_a_lire: plantes.length, plantes: opts.plantes ?? null }), lotId]);
    return lotId;
  });
}

export type ComptesLecture = { plantes_a_lire: number; plantes_lues: number; plantes_en_erreur: number; plantes_sautees: number; enonces_lus: number; enonces_rapproches: number };

async function comptesDeLecture(conn: PoolConnection, lotId: number, aLire: number): Promise<ComptesLecture> {
  const [l] = await requete(
    conn,
    "SELECT SUM(etat = 'lu') AS lues, SUM(etat = 'erreur') AS erreurs, SUM(etat = 'sauté') AS sautees, COALESCE(SUM(enonces), 0) AS enonces FROM litterature_lotus_lectures WHERE lot_id = ?",
    [lotId]
  );
  const [e] = await requete(conn, "SELECT COUNT(*) AS n FROM litterature_lotus_enonces WHERE lot_id = ?", [lotId]);
  return {
    plantes_a_lire: aLire,
    plantes_lues: Number(l?.lues ?? 0),
    plantes_en_erreur: Number(l?.erreurs ?? 0),
    plantes_sautees: Number(l?.sautees ?? 0),
    enonces_lus: Number(l?.enonces ?? 0),
    enonces_rapproches: Number(e?.n ?? 0),
  };
}

/**
 * Lit LOTUS plante par plante. Les plantes déjà lues dans ce lot sont sautées : relancer la même
 * lecture la reprend. Une plante en erreur est relue.
 */
export async function lireLotus(lotId: number, opts: OptionsLecture): Promise<ComptesLecture> {
  const sorte = "lotus-lecture";
  if (!reserver(sorte)) throw new Error("Une lecture de LOTUS tourne déjà.");
  try {
    const lot = await withMysqlConnection(conn => requete(conn, "SELECT comptes FROM litterature_lots WHERE id = ? AND nature = 'lotus-lecture'", [lotId]));
    if (!lot[0]) throw new Error(`Lot de lecture ${lotId} introuvable.`);
    const comptes = (typeof lot[0].comptes === "string" ? JSON.parse(lot[0].comptes) : lot[0].comptes) as { plantes?: number[] | null } | null;
    const seulement = opts.plantes ?? comptes?.plantes ?? undefined;
    const plantes = await withMysqlConnection(conn => plantesALire(conn, seulement ?? undefined));
    // Lot L4 : une fiche est faite quand sa ligne est « lu » ou « sauté ». Un QID déjà lu pour de bon
    // dans ce lot (ligne « lu » sans note) n'est pas relu : ses autres fiches le reprennent.
    const lignesDuLot = await withMysqlConnection(conn =>
      requete(conn, "SELECT plant_id, plante_qid, etat, erreur FROM litterature_lotus_lectures WHERE lot_id = ?", [lotId])
    );
    const faites = new Set(lignesDuLot.filter(r => r.etat === "lu" || r.etat === "sauté").map(r => Number(r.plant_id)));
    const lectureDuQid = new Map<string, number>();
    for (const r of lignesDuLot) if (r.etat === "lu" && (r.erreur === null || r.erreur === undefined)) lectureDuQid.set(texte(r.plante_qid), Number(r.plant_id));
    // « Relire les plantes en erreur » : celles-là seules ; la portée du lot ne change pas.
    const enErreur = opts.seulementErreurs ? new Set(lignesDuLot.filter(r => r.etat === "erreur").map(r => Number(r.plant_id))) : null;
    const aLire = enErreur ? plantes.filter(p => enErreur.has(p.id)) : plantes;
    const groupes = await withMysqlConnection(conn => groupesDeLecture(conn, aLire));
    const referentiel = opts.referentiel ?? (await lireReferentiel(lecteurDuSite));
    const limite = opts.limite ?? LIMITE_LOTUS_PAR_PLANTE;
    const pause = opts.pauseMs ?? PAUSE_ENTRE_PLANTES_MS;
    const sleep = opts.sleep ?? dormir;
    // Lot L4 : un essai de plus au client (délai, débit, réseau), 55 s par essai ; le reste est
    // réessayé ou redécoupé page par page (lotusPages.ts).
    const lireSparql = opts.lireSparql ?? (q => sparqlQuery(q, { maxRetries: 1, timeoutMs: DELAI_SPARQL_LOTUS_MS }));
    const taillePage = opts.taillePage ?? TAILLE_PAGE_LOTUS;

    await withMysqlConnection(conn => conn.query("UPDATE litterature_lots SET etat = 'en cours', fini_le = NULL WHERE id = ?", [lotId]));
    let fait = enErreur ? 0 : aLire.filter(p => faites.has(p.id)).length;
    noterAvancement(lotId, sorte, {
      total: aLire.length,
      fait,
      message: enErreur ? "Relecture des plantes en erreur" : "Lecture de LOTUS",
      debut: Date.now(),
      fin: null,
      erreur: null,
    });

    const ecrireLigne = (plantId: number, qid: string, etat: string, enonces: number, erreur: string | null) =>
      withMysqlConnection(conn =>
        conn.query(
          `INSERT INTO litterature_lotus_lectures (lot_id, plant_id, plante_qid, etat, enonces, erreur) VALUES (?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE etat = VALUES(etat), enonces = VALUES(enonces), erreur = VALUES(erreur), lu_le = CURRENT_TIMESTAMP`,
          [lotId, plantId, qid, etat, enonces, erreur === null ? null : erreur.slice(0, 500)]
        )
      );

    let premier = true;
    for (const groupe of groupes) {
      const restantes = groupe.fiches.filter(id => !faites.has(id));
      if (!restantes.length) continue;
      const qid = groupe.qid;
      // Un QID à cible vide n'est pas lu du tout.
      if (groupe.saute !== null || groupe.lecteur === null) {
        for (const id of restantes) {
          await ecrireLigne(id, qid, "sauté", 0, `QID sauté (fichier des cibles) : ${groupe.saute ?? "aucune fiche cible"}`);
          faites.add(id);
          fait++;
        }
        noterAvancement(lotId, sorte, { fait, message: `${qid} : sauté (fichier des cibles)` });
        continue;
      }
      let lecteur = lectureDuQid.get(qid) ?? null;
      let etat = "lu";
      let erreur: string | null = null;
      if (lecteur === null) {
        lecteur = groupe.lecteur;
        if (!premier) await sleep(pause);
        premier = false;
        let enonces: ReturnType<typeof enoncesLotus> = [];
        try {
          const lu = await lireTaxonParPages(qid, { lireSparql, taille: taillePage, plafond: limite, pauseMs: pause, sleep });
          enonces = enoncesLotus(lu.bindings, "compound");
        } catch (err) {
          etat = "erreur";
          erreur = (err instanceof Error ? err.message : String(err)).slice(0, 500);
        }
        const lignes: unknown[][] = [];
        for (const enonce of enonces) {
          let ids = referentiel.moleculesParQid.get(enonce.qid) ?? [];
          let par = "identifiant Wikidata";
          if (ids.length === 0 && enonce.inchikey) {
            ids = referentiel.moleculesParInchikey.get(enonce.inchikey.toUpperCase()) ?? [];
            par = "InChIKey";
          }
          for (const moleculeId of ids) {
            lignes.push([
              lotId,
              lecteur,
              enonce.qid,
              enonce.nom.slice(0, 255) || null,
              enonce.inchikey.slice(0, 30) || null,
              enonce.referenceQid,
              (normalizeDoi(enonce.doi) ?? "").slice(0, 100) || null,
              enonce.titre.slice(0, 500) || null,
              enonce.annee,
              moleculeId,
              par,
            ]);
          }
        }
        await withMysqlConnection(async conn => {
          for (let i = 0; i < lignes.length; i += 500) {
            const paquet = lignes.slice(i, i + 500);
            await conn.query(
              `INSERT IGNORE INTO litterature_lotus_enonces (lot_id, plant_id, compose_qid, compose_nom, inchikey, reference_qid, doi, titre, annee, molecule_id, rapproche_par) VALUES ${paquet
                .map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
                .join(", ")}`,
              paquet.flat()
            );
          }
        });
        await ecrireLigne(lecteur, qid, etat, enonces.length, erreur);
        if (etat === "lu") {
          faites.add(lecteur);
          lectureDuQid.set(qid, lecteur);
        }
        if (restantes.includes(lecteur)) fait++;
        noterAvancement(lotId, sorte, { fait, message: `${qid} : ${enonces.length} énoncés${erreur ? ` (erreur : ${erreur})` : ""}` });
      }
      // Les autres fiches du QID : pas de requête, une ligne qui renvoie à la fiche lue.
      for (const id of restantes) {
        if (id === lecteur) continue;
        const note = `même QID que la fiche ${lecteur}`;
        await ecrireLigne(id, qid, etat, 0, erreur === null ? note : `${note} : ${erreur}`);
        if (etat === "lu") faites.add(id);
        fait++;
      }
      if (restantes.length > 1) noterAvancement(lotId, sorte, { fait });
    }

    return await withMysqlConnection(async conn => {
      const resultat = await comptesDeLecture(conn, lotId, plantes.length);
      await finirLot(conn, lotId, { etat: "fini", comptes: { ...resultat, plantes: seulement ?? null } });
      noterAvancement(lotId, sorte, { fin: Date.now(), message: "Lecture finie" });
      return resultat;
    });
  } catch (err) {
    await withMysqlConnection(conn =>
      conn.query("UPDATE litterature_lots SET etat = 'interrompu', note = ? WHERE id = ?", [`Interrompue : ${err instanceof Error ? err.message : String(err)}`.slice(0, 1000), lotId])
    ).catch(() => undefined);
    throw err;
  } finally {
    liberer(sorte);
  }
}

/** Lance la lecture sans l'attendre (la page suit l'avancement). */
export function lancerLecture(lotId: number, opts: OptionsLecture): void {
  lancerEnFond(lotId, "lotus-lecture", () => lireLotus(lotId, opts));
}

// ─── 1 ter. Lecture limitée : la liste avant lancement (lot L4) ───────────────

export type FicheDeLaListe = { id: number; nom: string; cle: string | null };

export type GroupeDeLaListe = {
  qid: string;
  /** Règle du fichier des cibles quand le QID est sauté (pas lu). */
  saute: string | null;
  /** La fiche qui lira le QID ; les autres recevront « même QID que la fiche N ». */
  lecteur: number | null;
  /** La cible du fichier des cibles, si elle en donne une (fusions suivies). */
  cible: FicheDeLaListe | null;
  fiches: FicheDeLaListe[];
};

export type ListeAvantLecture = {
  /** Fiches qui ont un QID : celles que la lecture recevra. */
  fiches: number;
  qids: number;
  /** Fiches des QID qui seront lus (les autres sont sautées). */
  aLire: number;
  sautees: number;
  groupes: GroupeDeLaListe[];
  sansQid: Array<{ id: number; nom: string }>;
  inconnues: number[];
  /** Les identifiants à passer à « lancer la lecture ». */
  plantes: number[];
};

async function clesE(conn: PoolConnection, ids: number[]): Promise<Map<number, string>> {
  if (!ids.length) return new Map();
  try {
    const rows = await requete(conn, `SELECT cle, ligne_id FROM nettoyage_cles WHERE table_nom = 'plants' AND ligne_id IN (${ids.map(() => "?").join(", ")}) ORDER BY cle`, ids);
    const cles = new Map<number, string>();
    for (const r of rows) if (!cles.has(Number(r.ligne_id))) cles.set(Number(r.ligne_id), texte(r.cle));
    return cles;
  } catch (err) {
    if ((err as { code?: string })?.code === "ER_NO_SUCH_TABLE") return new Map();
    throw err;
  }
}

async function construireLaListe(
  conn: PoolConnection,
  plantes: Array<{ id: number; qid: string }>,
  sansQid: Array<{ id: number; nom: string }>,
  inconnues: number[]
): Promise<ListeAvantLecture> {
  const groupes = await groupesDeLecture(conn, plantes);
  const ids = [...new Set([...plantes.map(p => p.id), ...groupes.flatMap(g => (g.cible !== null ? [g.cible] : []))])];
  const noms = await nomsDesPlantes(conn, ids);
  const cles = await clesE(conn, ids);
  const fiche = (id: number): FicheDeLaListe => ({ id, nom: noms.get(id) ?? "", cle: cles.get(id) ?? null });
  const liste = groupes.map(g => ({
    qid: g.qid,
    saute: g.saute,
    lecteur: g.lecteur,
    cible: g.cible !== null ? { ...fiche(g.cible), cle: g.cle ?? cles.get(g.cible) ?? null } : null,
    fiches: g.fiches.map(fiche),
  }));
  const sautees = liste.filter(g => g.saute !== null).reduce((n, g) => n + g.fiches.length, 0);
  return {
    fiches: plantes.length,
    qids: liste.length,
    aLire: plantes.length - sautees,
    sautees,
    groupes: liste,
    sansQid,
    inconnues,
    plantes: liste.flatMap(g => g.fiches.map(f => f.id)),
  };
}

/**
 * « Lire les QID jamais lus » : les fiches dont le QID actuel n'a jamais été lu avec succès — aucune
 * ligne « lu » de litterature_lotus_lectures avec ce QID, toutes lectures confondues (un QID lu
 * avec 0 énoncé, ou repris d'une autre fiche, compte comme lu). N'écrit rien.
 */
export async function listeDesQidJamaisLus(): Promise<ListeAvantLecture> {
  return withMysqlConnection(async conn => {
    const lus = new Set((await requete(conn, "SELECT DISTINCT plante_qid FROM litterature_lotus_lectures WHERE etat = 'lu'")).map(r => texte(r.plante_qid).toUpperCase()));
    const plantes = (await plantesALire(conn)).filter(p => !lus.has(p.qid));
    return construireLaListe(conn, plantes, [], []);
  });
}

/** « Lire ces fiches » : la même liste pour des identifiants donnés. N'écrit rien. */
export async function listeDesFiches(ids: number[]): Promise<ListeAvantLecture> {
  const uniques = [...new Set(ids.filter(id => Number.isInteger(id) && id > 0))];
  return withMysqlConnection(async conn => {
    if (!uniques.length) return construireLaListe(conn, [], [], []);
    const rows = await requete(conn, `SELECT id, name, latin_name, wikidata_qid FROM plants WHERE id IN (${uniques.map(() => "?").join(", ")}) ORDER BY id`, uniques);
    const trouvees = new Set(rows.map(r => Number(r.id)));
    const plantes: Array<{ id: number; qid: string }> = [];
    const sansQid: Array<{ id: number; nom: string }> = [];
    for (const r of rows) {
      const qid = /Q[1-9]\d*/i.exec(texte(r.wikidata_qid))?.[0].toUpperCase() ?? "";
      if (qid) plantes.push({ id: Number(r.id), qid });
      else sansQid.push({ id: Number(r.id), nom: texte(r.name) || texte(r.latin_name) });
    }
    return construireLaListe(conn, plantes, sansQid, uniques.filter(id => !trouvees.has(id)).sort((a, b) => a - b));
  });
}

// ─── 1 bis. Les plantes en erreur (14.12) ────────────────────────────────────

export type PlanteEnErreur = { plantId: number; nom: string; qid: string; erreur: string; sorte: SorteDErreurLotus; luLe: string | null };

/** Les plantes en erreur d'une lecture, avec la sorte de leur erreur. N'écrit rien. */
export async function plantesEnErreur(lotId: number): Promise<PlanteEnErreur[]> {
  const rows = await withMysqlConnection(conn =>
    requete(
      conn,
      `SELECT x.plant_id, x.plante_qid, x.erreur, x.lu_le, p.name
         FROM litterature_lotus_lectures x LEFT JOIN plants p ON p.id = x.plant_id
        WHERE x.lot_id = ? AND x.etat = 'erreur' ORDER BY x.plant_id`,
      [lotId]
    )
  );
  return rows.map(r => ({
    plantId: Number(r.plant_id),
    nom: texte(r.name),
    qid: texte(r.plante_qid),
    erreur: texte(r.erreur),
    sorte: sorteDErreurLotus(texte(r.erreur)),
    luLe: r.lu_le instanceof Date ? r.lu_le.toISOString() : r.lu_le ? texte(r.lu_le) : null,
  }));
}

/** Pourquoi une relecture des erreurs serait refusée ; null si elle peut se faire. */
export async function refusDeRelecture(lotId: number): Promise<string | null> {
  return withMysqlConnection(async conn => {
    const [lot] = await requete(conn, "SELECT etat FROM litterature_lots WHERE id = ? AND nature = 'lotus-lecture'", [lotId]);
    if (!lot) return `Lecture de LOTUS ${lotId} introuvable.`;
    if (texte(lot.etat) !== "fini") return "La lecture n'est pas finie : la reprendre, ce qui relit aussi ses plantes en erreur.";
    const [n] = await requete(conn, "SELECT COUNT(*) AS n FROM litterature_lotus_lectures WHERE lot_id = ? AND etat = 'erreur'", [lotId]);
    if (Number(n?.n ?? 0) === 0) return "Aucune plante en erreur dans cette lecture.";
    return null;
  });
}

/**
 * Relit les plantes en erreur d'une lecture finie, elles seules. N'écrit que dans les tables de
 * travail (litterature_lotus_enonces, sans doublon : INSERT IGNORE sur la clé unique ;
 * litterature_lotus_lectures, l'état de la plante) et le lot. Les énoncés nouveaux entrent dans
 * le prochain aperçu ; une application déjà faite ne les a pas vus : relancer « Appliquer », qui
 * ne recrée rien de ce qui existe.
 */
export async function relireLesErreurs(lotId: number, opts: OptionsLecture): Promise<ComptesLecture> {
  const refus = await refusDeRelecture(lotId);
  if (refus) throw new Error(refus);
  return lireLotus(lotId, { ...opts, plantes: undefined, seulementErreurs: true });
}

/** Lance la relecture des erreurs sans l'attendre. */
export function lancerRelecture(lotId: number, opts: OptionsLecture): void {
  lancerEnFond(lotId, "lotus-lecture", () => relireLesErreurs(lotId, opts));
}

// ─── 2. L'aperçu ─────────────────────────────────────────────────────────────

export type Rapport = {
  plantId: number;
  moleculeId: number;
  composeQid: string;
  composeNom: string;
  referenceQid: string;
  doi: string;
  titre: string;
  annee: number | null;
  rapprochePar: string;
  planteQid: string;
};

export type ExempleLotus = {
  plante: string;
  molecule: string;
  doi: string;
  titre: string;
  annee: number | null;
  action: string;
};

export type ApercuLotus = {
  lectureLotId: number;
  etatLecture: string;
  mode: ModeMethode;
  comptes: {
    plantes_lues: number;
    plantes_en_erreur: number;
    enonces_lus: number;
    enonces_rapproches: number;
    enonces_sans_reference: number;
    references_sans_doi_ni_fiche: number;
    couples: number;
    couples_existants: number;
    couples_a_creer: number;
    references: number;
    fiches_existantes: number;
    /** Lot N2, deuxième complément : parmi elles, les fiches l3- d'une application d'avant, reprises par leur DOI au lieu d'être recréées. */
    fiches_l3_reprises: number;
    dois_a_lire: number;
    liens_nouveaux_au_plus: number;
    liens_deja_la: number;
  };
  appelsOpenAlexEstimes: number;
  coutEstimeUsd: number;
  exemples: ExempleLotus[];
  /** Lot N2 : une fiche par taxon. Couples nouveaux par fiche cible, QID sautés et pourquoi. */
  taxons: {
    couplesParCible: Array<{ plantId: number; nom: string; cle: string | null; couplesNouveaux: number }>;
    qidSautes: QidSaute[];
    total: number;
  };
  /**
   * Lot N2, chiffres de production (16.12) : ce que l'application ne posera pas, en couples
   * plante–molécule, et pourquoi. couplesLus : couples des énoncés rapprochés, sur la fiche lue.
   * sansReference : aucun énoncé du couple n'a de référence. qidSautes : le QID de la plante est
   * sauté (fichier des cibles). regroupes : couples lus sur plusieurs fiches d'un taxon, réunis sur
   * la fiche cible (pas une perte). niDoiNiFiche : aucune référence n'a de DOI ni de fiche.
   * selonOpenAlex : couples qui ne tiennent qu'à des DOI à lire dans OpenAlex ; un DOI inconnu
   * d'OpenAlex les fera perdre (compté par l'application). plantesTronquees : plantes lues au
   * plafond de la lecture (limiteParPlante énoncés), dont la liste peut être incomplète.
   */
  ecarts: {
    couplesLus: number;
    sansReference: number;
    qidSautes: number;
    regroupes: number;
    niDoiNiFiche: number;
    selonOpenAlex: number;
    plantesTronquees: number;
    limiteParPlante: number;
  };
};

type Plan = ApercuLotus & {
  rapports: Rapport[];
  doisALire: string[];
  couplesExistants: Set<string>;
  liensExistants: Set<string>;
  index: Awaited<ReturnType<typeof indexDesFiches>>;
};

const cleCouple = (plantId: number, moleculeId: number) => `${plantId}:${moleculeId}`;

async function parPaquets<T>(ids: number[], taille: number, lire: (paquet: number[]) => Promise<T[]>): Promise<T[]> {
  const tout: T[] = [];
  for (let i = 0; i < ids.length; i += taille) tout.push(...(await lire(ids.slice(i, i + taille))));
  return tout;
}

async function planDuLotus(conn: PoolConnection, lectureLotId: number): Promise<Plan> {
  const [lot] = await requete(conn, "SELECT etat FROM litterature_lots WHERE id = ? AND nature = 'lotus-lecture'", [lectureLotId]);
  if (!lot) throw new Error(`Lecture de LOTUS ${lectureLotId} introuvable.`);
  const reglages = await lireReglages(conn);
  const mode = reglages.modes.A;
  const [lectures] = await requete(
    conn,
    "SELECT SUM(etat = 'lu') AS lues, SUM(etat = 'erreur') AS erreurs, COALESCE(SUM(enonces), 0) AS enonces, COALESCE(SUM(enonces >= ?), 0) AS tronquees FROM litterature_lotus_lectures WHERE lot_id = ?",
    [LIMITE_LOTUS_PAR_PLANTE, lectureLotId]
  );
  const rows = await requete(
    conn,
    `SELECT e.plant_id, e.molecule_id, e.compose_qid, e.compose_nom, e.reference_qid, e.doi, e.titre, e.annee, e.rapproche_par, l.plante_qid
     FROM litterature_lotus_enonces e JOIN litterature_lotus_lectures l ON l.lot_id = e.lot_id AND l.plant_id = e.plant_id
     WHERE e.lot_id = ? ORDER BY e.plant_id, e.molecule_id, e.reference_qid`,
    [lectureLotId]
  );
  let sansReference = 0;
  const lus: Rapport[] = [];
  const couplesLus = new Set<string>();
  const couplesAvecReference = new Set<string>();
  for (const row of rows) {
    const rapport: Rapport = {
      plantId: Number(row.plant_id),
      moleculeId: Number(row.molecule_id),
      composeQid: texte(row.compose_qid),
      composeNom: texte(row.compose_nom),
      referenceQid: texte(row.reference_qid),
      doi: normalizeDoi(texte(row.doi)) ?? "",
      titre: texte(row.titre),
      annee: entier(row.annee),
      rapprochePar: texte(row.rapproche_par),
      planteQid: texte(row.plante_qid),
    };
    couplesLus.add(cleCouple(rapport.plantId, rapport.moleculeId));
    if (!rapport.referenceQid && !rapport.doi) {
      sansReference += 1;
      continue;
    }
    couplesAvecReference.add(cleCouple(rapport.plantId, rapport.moleculeId));
    lus.push(rapport);
  }
  // Lot N2 : une seule fiche par taxon (QID).
  // Lot L4 : les fiches qui portaient le QID sans le relire comptent comme lues (règle « plusieurs fiches »).
  const autresFichesLues = new Map<string, number[]>();
  for (const l of await requete(conn, "SELECT plant_id, plante_qid FROM litterature_lotus_lectures WHERE lot_id = ? AND etat = 'lu'", [lectureLotId])) {
    const qid = texte(l.plante_qid);
    autresFichesLues.set(qid, [...(autresFichesLues.get(qid) ?? []), Number(l.plant_id)]);
  }
  const ciblage = await ciblerParTaxon(conn, lus, autresFichesLues);
  const rapports = ciblage.rapports;
  const qidSautes = new Set(ciblage.qidSautes.map(q => q.qid));
  const couplesSautes = new Set(lus.filter(r => qidSautes.has(r.planteQid)).map(r => cleCouple(r.plantId, r.moleculeId)));

  const index = await indexDesFiches(conn);
  const plantes = [...new Set(rapports.map(r => r.plantId))];
  const { couplesExistants, liensExistants } = await etatDesCouples(conn, plantes);

  const couples = new Set<string>();
  const couplesAppliquables = new Set<string>();
  const references = new Set<string>();
  const fichesExistantes = new Set<number>();
  const doisALire = new Set<string>();
  const couplesParFiche = new Set<string>();
  let sansDoiNiFiche = 0;
  const liensNouveaux = new Set<string>();
  const liensDejaLa = new Set<string>();
  const exemples: ExempleLotus[] = [];
  for (const r of rapports) {
    const couple = cleCouple(r.plantId, r.moleculeId);
    couples.add(couple);
    references.add(r.doi || r.referenceQid);
    const fiche = (r.doi ? index.parDoi.get(r.doi) : undefined) ?? (r.referenceQid ? index.parQid.get(r.referenceQid) : undefined);
    let action: string;
    if (fiche !== undefined) {
      fichesExistantes.add(fiche);
      const cle = `${couple}:${fiche}`;
      if (liensExistants.has(cle)) {
        liensDejaLa.add(cle);
        action = "lien déjà posé";
      } else {
        liensNouveaux.add(cle);
        action = `lien vers la fiche ${fiche}`;
      }
      couplesAppliquables.add(couple);
      couplesParFiche.add(couple);
    } else if (r.doi) {
      doisALire.add(r.doi);
      liensNouveaux.add(`${couple}:doi:${r.doi}`);
      couplesAppliquables.add(couple);
      action = "fiche à créer (OpenAlex), puis lien";
    } else {
      sansDoiNiFiche += 1;
      action = "ni DOI ni fiche : passé";
    }
    if (exemples.length < 12 && (exemples.length < 6 || !action.startsWith("ni DOI"))) {
      exemples.push({ plante: String(r.plantId), molecule: `${r.moleculeId} (${r.composeNom || r.composeQid})`, doi: r.doi, titre: r.titre, annee: r.annee, action });
    }
  }
  // Les noms des plantes des exemples.
  const idsPlantes = [...new Set(exemples.map(e => Number(e.plante)))];
  if (idsPlantes.length) {
    const noms = new Map(
      (await requete(conn, `SELECT id, latin_name, name FROM plants WHERE id IN (${idsPlantes.map(() => "?").join(", ")})`, idsPlantes)).map(r => [
        Number(r.id),
        texte(r.latin_name) || texte(r.name),
      ])
    );
    for (const e of exemples) e.plante = `${noms.get(Number(e.plante)) ?? e.plante} (${e.plante})`;
  }

  const couplesACreer = mode === "automatique" ? [...couplesAppliquables].filter(c => !couplesExistants.has(c)).length : 0;
  const parCible = new Map<number, number>(plantes.map(p => [p, 0]));
  for (const c of couplesAppliquables) {
    if (couplesExistants.has(c)) continue;
    const plante = Number(c.split(":")[0]);
    parCible.set(plante, (parCible.get(plante) ?? 0) + 1);
  }
  const nomsCibles = await nomsDesPlantes(conn, [...parCible.keys()]);
  const couplesParCible = [...parCible]
    .map(([plantId, couplesNouveaux]) => ({ plantId, nom: nomsCibles.get(plantId) ?? "", cle: ciblage.clesDesCibles.get(plantId) ?? null, couplesNouveaux }))
    .sort((a, b) => b.couplesNouveaux - a.couplesNouveaux || a.plantId - b.plantId);
  const appels = Math.ceil(doisALire.size / 100);
  const reprises = await parPaquets([...fichesExistantes], 500, paquet =>
    requete(conn, `SELECT id FROM bibliography_entries WHERE id IN (${paquet.map(() => "?").join(", ")}) AND entry_key LIKE 'l3-%'`, paquet)
  );
  return {
    lectureLotId,
    etatLecture: texte(lot.etat),
    mode,
    comptes: {
      plantes_lues: Number(lectures?.lues ?? 0),
      plantes_en_erreur: Number(lectures?.erreurs ?? 0),
      enonces_lus: Number(lectures?.enonces ?? 0),
      enonces_rapproches: rows.length,
      enonces_sans_reference: sansReference,
      references_sans_doi_ni_fiche: sansDoiNiFiche,
      couples: couples.size,
      couples_existants: [...couples].filter(c => couplesExistants.has(c)).length,
      couples_a_creer: couplesACreer,
      references: references.size,
      fiches_existantes: fichesExistantes.size,
      fiches_l3_reprises: reprises.length,
      dois_a_lire: doisALire.size,
      liens_nouveaux_au_plus: liensNouveaux.size,
      liens_deja_la: liensDejaLa.size,
    },
    appelsOpenAlexEstimes: appels,
    coutEstimeUsd: Number((appels * COUT_LOT_DOI_USD).toFixed(4)),
    exemples,
    taxons: { couplesParCible, qidSautes: ciblage.qidSautes, total: couplesParCible.reduce((s, c) => s + c.couplesNouveaux, 0) },
    ecarts: {
      couplesLus: couplesLus.size,
      sansReference: [...couplesLus].filter(c => !couplesAvecReference.has(c)).length,
      qidSautes: couplesSautes.size,
      regroupes: couplesAvecReference.size - couplesSautes.size - couples.size,
      niDoiNiFiche: [...couples].filter(c => !couplesAppliquables.has(c)).length,
      selonOpenAlex: [...couplesAppliquables].filter(c => !couplesParFiche.has(c)).length,
      plantesTronquees: Number(lectures?.tronquees ?? 0),
      limiteParPlante: LIMITE_LOTUS_PAR_PLANTE,
    },
    rapports,
    doisALire: [...doisALire].sort(),
    couplesExistants,
    liensExistants,
    index,
  };
}

/** L'aperçu : il n'écrit rien. */
export async function apercuLotus(lectureLotId: number): Promise<ApercuLotus> {
  return withMysqlConnection(async conn => {
    const { rapports: _r, doisALire: _d, couplesExistants: _c, liensExistants: _l, index: _i, ...apercu } = await planDuLotus(conn, lectureLotId);
    return apercu;
  });
}

// ─── 3. Appliquer ────────────────────────────────────────────────────────────

export type OptionsApplication = {
  userId: number | null;
  openalex?: ReturnType<typeof getOpenAlexClient>;
  now?: () => Date;
};

export type ResultatApplication = { lotId: number; comptes: Record<string, number>; coutUsd: number; appelsOpenAlex: number; journal: LigneJournal[] };

export async function preparerApplication(lectureLotId: number, userId: number | null): Promise<number> {
  return withMysqlConnection(async conn => {
    const [lot] = await requete(conn, "SELECT etat FROM litterature_lots WHERE id = ? AND nature = 'lotus-lecture'", [lectureLotId]);
    if (!lot) throw new Error(`Lecture de LOTUS ${lectureLotId} introuvable.`);
    // Lot N2 : seule une lecture « fini » s'applique (une lecture interrompue ou abandonnée, non).
    if (texte(lot.etat) !== "fini") throw new Error(`La lecture n'est pas finie (« ${texte(lot.etat)} ») : la reprendre jusqu'au bout, ou l'abandonner.`);
    return creerLot(conn, { nature: "lotus-application", methode: "A", userId, note: `D'après la lecture de LOTUS n° ${lectureLotId}` });
  });
}

export async function executerApplication(lotId: number, lectureLotId: number, opts: OptionsApplication): Promise<ResultatApplication> {
  const sorte = "lotus-application";
  if (!reserver(sorte)) throw new Error("Une application de LOTUS tourne déjà.");
  const openalex = opts.openalex ?? getOpenAlexClient();
  const meter: OpenAlexMeter = { calls: 0, costUsd: 0 };
  const date = (opts.now?.() ?? new Date()).toISOString().slice(0, 10);
  try {
    return await withMysqlConnection(async conn => {
      const journal = new Journal(conn, lotId);
      const comptes: Record<string, number> = {
        fiches_creees: 0,
        dois_introuvables: 0,
        couples_crees: 0,
        couples_sans_fiche: 0,
        liens_automatiques: 0,
        liens_proposes: 0,
        liens_deja_la: 0,
        references_sans_fiche: 0,
      };
      try {
        const plan = await planDuLotus(conn, lectureLotId);
        noterAvancement(lotId, sorte, { total: plan.rapports.length, fait: 0, message: `Lecture de ${plan.doisALire.length} DOI dans OpenAlex`, debut: Date.now(), fin: null, erreur: null });
        await journal.noter("début", "lot", null, `Mode de la méthode A : ${plan.mode}. ${plan.rapports.length} énoncés rapprochés, ${plan.doisALire.length} DOI à lire dans OpenAlex.`);

        // OpenAlex d'abord : si la lecture échoue, rien n'est écrit dans les données du site.
        const { works } = plan.doisALire.length
          ? await openalex.getWorksByDoi(plan.doisALire, { access: "reserved", meter, select: CHAMPS_FICHE })
          : { works: new Map() };
        for (const doi of plan.doisALire) {
          const work = works.get(doi);
          if (!work) {
            comptes.dois_introuvables += 1;
            await journal.noter("introuvable", "doi", doi, "DOI inconnu d'OpenAlex : aucune fiche créée, aucun lien.");
            continue;
          }
          const fiche = await ficheDepuisOpenAlex(conn, work, { methode: "A", lotId, userId: opts.userId, index: plan.index, journal, date });
          if (fiche?.creee) comptes.fiches_creees += 1;
        }

        const statut = plan.mode === "automatique" ? "automatique" : "proposé";
        await poserLiensA(conn, plan.rapports, {
          lotId,
          date,
          mode: plan.mode,
          index: plan.index,
          couplesExistants: plan.couplesExistants,
          liensExistants: plan.liensExistants,
          journal,
          comptes,
          avancer: fait => noterAvancement(lotId, sorte, { fait, message: "Liens en cours d'écriture" }),
        });
        await journal.noter(
          "fin",
          "lot",
          null,
          `${comptes.fiches_creees} fiches créées, ${comptes.couples_crees} couples créés, ${comptes.liens_automatiques + comptes.liens_proposes} liens posés (${statut}), ${comptes.liens_deja_la} déjà là, ${comptes.dois_introuvables} DOI introuvables, ${comptes.couples_sans_fiche} couples sans aucune fiche d'article (non créés).`
        );
        await journal.vider();
        await finirLot(conn, lotId, { etat: "fini", comptes, coutUsd: meter.costUsd, appels: meter.calls });
        noterAvancement(lotId, sorte, { fait: plan.rapports.length, fin: Date.now(), message: "Application finie" });
        return { lotId, comptes, coutUsd: meter.costUsd, appelsOpenAlex: meter.calls, journal: journal.lignes };
      } catch (err) {
        await journal.noter("erreur", "lot", null, err instanceof Error ? err.message : String(err)).catch(() => undefined);
        await journal.vider().catch(() => undefined);
        await finirLot(conn, lotId, { etat: "échec", comptes, coutUsd: meter.costUsd, appels: meter.calls, note: err instanceof Error ? err.message : String(err) });
        throw err;
      }
    });
  } finally {
    liberer(sorte);
  }
}

/**
 * Pose les liens de la méthode A pour des énoncés rapprochés : la fiche de l'article (par DOI, puis
 * par identifiant Wikidata de la référence), le couple dans plant_molecules s'il manque (en mode
 * automatique seulement), puis le lien. Un lien déjà posé n'est pas réécrit.
 */
export async function poserLiensA(
  conn: PoolConnection,
  rapports: readonly Rapport[],
  ctx: {
    lotId: number;
    date: string;
    mode: ModeMethode;
    index: Awaited<ReturnType<typeof indexDesFiches>>;
    couplesExistants: Set<string>;
    liensExistants: Set<string>;
    journal: Journal;
    comptes: Record<string, number>;
    avancer?: (fait: number) => void;
  }
): Promise<void> {
  const { lotId, date, index, journal, comptes } = ctx;
  for (const cle of ["couples_crees", "liens_automatiques", "liens_proposes", "liens_deja_la", "references_sans_fiche"]) comptes[cle] ??= 0;
  const statut = ctx.mode === "automatique" ? "automatique" : "proposé";
  const couples = ctx.couplesExistants;
  const poses = new Set<string>();
  // Chiffres de production (16.12) : un couple dont aucune référence n'a donné de fiche n'est pas perdu sans le dire.
  const couplesVus = new Set<string>();
  const couplesServis = new Set<string>();
  let enAttente: unknown[][] = [];
  const vider = async () => {
    if (!enAttente.length) return;
    await conn.query(
      `INSERT INTO litterature_liens (entite_type, entite_id, entite_id2, bibliography_entry_id, methode, source, relation, plant_id, molecule_id, couple_cree, reference_wikidata, statut, motif, detail, lot_id)
       VALUES ${enAttente.map(() => "('couple', ?, ?, ?, 'A', 'LOTUS', 'rapporte la présence', ?, ?, ?, ?, ?, ?, ?, ?)").join(", ")}`,
      enAttente.flat()
    );
    enAttente = [];
  };
  let fait = 0;
  for (const r of rapports) {
    fait += 1;
    if (fait % 500 === 0) ctx.avancer?.(fait);
    const fiche = (r.doi ? index.parDoi.get(r.doi) : undefined) ?? (r.referenceQid ? index.parQid.get(r.referenceQid) : undefined);
    const couple = cleCouple(r.plantId, r.moleculeId);
    couplesVus.add(couple);
    if (fiche === undefined) {
      comptes.references_sans_fiche += 1;
      continue;
    }
    couplesServis.add(couple);
    const cle = `${couple}:${fiche}`;
    if (poses.has(cle)) continue;
    poses.add(cle);
    if (ctx.liensExistants.has(cle)) {
      comptes.liens_deja_la += 1;
      continue;
    }
    ctx.liensExistants.add(cle);
    let coupleCree = 0;
    if (statut === "automatique" && !couples.has(couple)) {
      // Lot N4b : une application de LOTUS (L).
      await conn.query("INSERT INTO plant_molecules (plant_id, molecule_id, source, notes, provenance) VALUES (?, ?, ?, ?, ?)", [
        r.plantId,
        r.moleculeId,
        SOURCE_PLANT_MOLECULES,
        `Créé automatiquement par le lot L3 (lot ${lotId}, ${date}) : LOTUS par Wikidata, ${r.composeQid} trouvé dans ${r.planteQid}, référence ${r.referenceQid || r.doi}.`,
        PROVENANCE_DE_L_ECRITURE.lotus,
      ]);
      couples.add(couple);
      coupleCree = 1;
      comptes.couples_crees += 1;
      await journal.noter("créé", "couple", couple, `plant_molecules : plante ${r.plantId}, molécule ${r.moleculeId} (${r.composeNom || r.composeQid}), source « ${SOURCE_PLANT_MOLECULES} »`);
    }
    enAttente.push([
      r.plantId,
      r.moleculeId,
      fiche,
      r.plantId,
      r.moleculeId,
      coupleCree,
      r.referenceQid || null,
      statut,
      statut === "proposé" ? "méthode A en mode « proposé »" : null,
      `Wikidata P703 : ${r.composeQid} trouvé dans ${r.planteQid} ; rapproché par ${r.rapprochePar} ; référence ${r.referenceQid || "sans QID"}${r.doi ? ` (DOI ${r.doi})` : ""}`.slice(0, 2000),
      lotId,
    ]);
    if (statut === "automatique") comptes.liens_automatiques += 1;
    else comptes.liens_proposes += 1;
    if (enAttente.length >= 500) await vider();
  }
  await vider();
  comptes.couples_sans_fiche = (comptes.couples_sans_fiche ?? 0) + [...couplesVus].filter(c => !couplesServis.has(c)).length;
}

/** Les couples de plant_molecules et les liens A déjà posés, pour ces plantes. */
export async function etatDesCouples(conn: PoolConnection, plantes: number[]): Promise<{ couplesExistants: Set<string>; liensExistants: Set<string> }> {
  const couplesExistants = new Set(
    (await parPaquets(plantes, 500, paquet => requete(conn, `SELECT plant_id, molecule_id FROM plant_molecules WHERE plant_id IN (${paquet.map(() => "?").join(", ")})`, paquet))).map(r =>
      cleCouple(Number(r.plant_id), Number(r.molecule_id))
    )
  );
  const liensExistants = new Set(
    (
      await parPaquets(plantes, 500, paquet =>
        requete(
          conn,
          `SELECT entite_id, entite_id2, bibliography_entry_id FROM litterature_liens WHERE methode = 'A' AND entite_type = 'couple' AND entite_id IN (${paquet.map(() => "?").join(", ")})`,
          paquet
        )
      )
    ).map(r => `${r.entite_id}:${r.entite_id2}:${r.bibliography_entry_id}`)
  );
  return { couplesExistants, liensExistants };
}

export function lancerApplication(lotId: number, lectureLotId: number, opts: OptionsApplication): void {
  lancerEnFond(lotId, "lotus-application", () => executerApplication(lotId, lectureLotId, opts));
}

// ─── Lot N2 : lectures bloquées ──────────────────────────────────────────────

/**
 * Au démarrage du service, rien ne tourne : un lot resté « en cours » a été coupé par un
 * redémarrage. Il devient « interrompu » (une lecture se reprend ou s'abandonne). Sans la table,
 * rien. Rend le nombre de lots changés.
 */
export async function interrompreLotsEnCours(): Promise<number> {
  try {
    return await withMysqlConnection(async conn => {
      const [r] = await conn.query(
        "UPDATE litterature_lots SET etat = 'interrompu', note = CONCAT_WS(' ', note, 'Interrompue par un redémarrage du service.') WHERE etat = 'en cours'"
      );
      return Number((r as { affectedRows?: number }).affectedRows ?? 0);
    });
  } catch (err) {
    if ((err as { code?: string })?.code === "ER_NO_SUCH_TABLE") return 0;
    throw err;
  }
}

/** Abandonne une lecture de LOTUS qui n'est pas finie : elle ne se reprend plus et ne s'applique pas. */
export async function abandonnerLecture(lotId: number): Promise<void> {
  await withMysqlConnection(async conn => {
    const [lot] = await requete(conn, "SELECT etat FROM litterature_lots WHERE id = ? AND nature = 'lotus-lecture'", [lotId]);
    if (!lot) throw new Error(`Lecture de LOTUS ${lotId} introuvable.`);
    const etat = texte(lot.etat);
    if (etat === "fini") throw new Error("La lecture est finie : rien à abandonner.");
    if (etat === "abandonné") return;
    await conn.query("UPDATE litterature_lots SET etat = 'abandonné', fini_le = CURRENT_TIMESTAMP, note = CONCAT_WS(' ', note, 'Abandonnée.') WHERE id = ?", [lotId]);
  });
}
