/**
 * Lot L3, étape 3 : enregistrer les candidats du pilote pour une entité.
 *
 * Le pilote (server/bibliographie/pilote.ts) ne fait que lire. Ici, ses candidats deviennent des
 * liens, selon les décisions de Ted (mesure du 12.12) :
 * - A : le couple plante–molécule « rapporte la présence » dans l'article de la référence LOTUS
 *   (même écriture que l'application en masse : `poserLiensA`) ;
 * - B : l'article « mentionne » l'entité, avec la phrase exacte (titre ou résumé) ; les autres
 *   entités nommées dans la phrase sont seulement proposées ;
 * - C : l'article « mentionne » la plante ou la molécule, avec le passage annoté exact ; les autres
 *   entités reconnues dans le passage sont seulement proposées. Pour un axe, le passage annote une
 *   autre entité, pas l'axe : ce lien n'a pas été mesuré, il est proposé ;
 * - E : l'article est une « suggestion » pour l'axe ;
 * - D : rien ne change.
 * Le mode d'une méthode (réglage « proposé ») l'emporte : ses nouveaux liens sont alors proposés.
 *
 * Un lien déjà posé (même entité, même fiche, même méthode) n'est pas réécrit. Seule exception : un
 * lien seulement proposé parce que l'entité était nommée dans l'extrait d'une autre devient
 * automatique quand le passage de l'entité elle-même le trouve ; sa ligne est archivée d'abord.
 */
import type { PoolConnection } from "mysql2/promise";
import { getOpenAlexClient, normalizeDoi, type OpenAlexMeter } from "../_core/openalex";
import { withMysqlConnection } from "../db/mysqlPool";
import { lecteurDuSite, type LecteurBase } from "../bibliographie/base";
import { lancerPilote, type Candidat, type ResultatPilote, type SourcesDuPilote } from "../bibliographie/pilote";
import type { TypeEntite } from "../bibliographie/dictionnaire";
import {
  CHAMPS_FICHE,
  creerLot,
  finirLot,
  Journal,
  lireReglages,
  RELATION_DE,
  requete,
  SOURCE_DE,
  type LigneJournal,
  type MethodeL3,
  type NatureLot,
  type Reglages,
} from "./commun";
import { ficheDepuisOpenAlex, indexDesFiches } from "./fiches";
import { etatDesCouples, poserLiensA, type Rapport } from "./lotusEnMasse";

/** Un extrait gardé : une phrase, ou un passage annoté, coupé à cette longueur. */
export const LONGUEUR_MAX_EXTRAIT = 1_000;

export type OptionsCandidats = {
  userId: number | null;
  nature?: Extract<NatureLot, "entite" | "file">;
  openalex?: ReturnType<typeof getOpenAlexClient>;
  /** Le lecteur du pilote (par défaut, la base du site). */
  lire?: LecteurBase;
  /** Réglages du pilote (tests : ceux des réponses enregistrées). */
  pilote?: Pick<SourcesDuPilote, "resultatsParRecherche" | "limiteLotus" | "maxArticlesEuropePmc" | "now">;
  maxAppelsOpenAlex?: number;
  now?: () => Date;
};

export type ResultatCandidats = {
  lotId: number;
  entite: { type: TypeEntite; id: number; nom: string };
  comptes: Record<string, number>;
  coutUsd: number;
  appelsOpenAlex: number;
  journal: LigneJournal[];
  methodes: ResultatPilote["methodes"];
};

type EntiteNommee = { type: TypeEntite; id: number; nom: string };

/** « plante:150008:Boswellia sacra ; molecule:30002:Linalol ; … 3 de plus » */
export function lireEntites(texte: string): EntiteNommee[] {
  const entites: EntiteNommee[] = [];
  for (const morceau of texte.split(" ; ")) {
    const m = /^(plante|molecule|axe):(\d+):(.*)$/.exec(morceau.trim());
    if (m) entites.push({ type: m[1] as TypeEntite, id: Number(m[2]), nom: m[3] });
  }
  return entites;
}

const accesOuvert = (valeur: string): number | null => (valeur === "oui" ? 1 : valeur === "non" ? 0 : null);

/** La méthode A d'un candidat : la plante, la molécule et la référence, lues dans le candidat. */
function rapportDe(c: Candidat): Rapport | null {
  const autre = lireEntites(c.autres_entites)[0];
  if (!autre) return null;
  const plantId = c.entite_type === "plante" ? c.entite_id : autre.type === "plante" ? autre.id : null;
  const moleculeId = c.entite_type === "molecule" ? c.entite_id : autre.type === "molecule" ? autre.id : null;
  if (plantId === null || moleculeId === null) return null;
  const p703 = /Wikidata P703 : (Q\d+) trouvé dans (Q\d+)/.exec(c.detail_source);
  if (!p703) return null;
  // « composé trouvé dans taxon », dans les deux sens du pilote.
  const [compose, plante] = [p703[1], p703[2]];
  return {
    plantId,
    moleculeId,
    composeQid: compose,
    composeNom: c.entite_type === "plante" ? autre.nom : c.entite_nom,
    referenceQid: /référence (Q\d+)/.exec(c.detail_source)?.[1] ?? "",
    doi: normalizeDoi(c.doi) ?? "",
    titre: c.titre,
    annee: c.annee,
    rapprochePar: /rapproché par ([^;]+)/.exec(c.detail_source)?.[1].trim() ?? "",
    planteQid: plante,
  };
}

type LienAPoser = {
  entiteType: string;
  entiteId: number;
  ficheCle: string;
  methode: MethodeL3;
  statut: "automatique" | "proposé";
  motif: string | null;
  candidat: Candidat;
};

/** Les liens que les candidats B, C et E demandent, selon les décisions et les modes. */
function liensDemandes(candidats: readonly Candidat[], reglages: Reglages): LienAPoser[] {
  const liens: LienAPoser[] = [];
  const vus = new Set<string>();
  const ajouter = (lien: LienAPoser) => {
    const cle = `${lien.entiteType}:${lien.entiteId}:${lien.ficheCle}:${lien.methode}`;
    if (vus.has(cle)) {
      // Un lien automatique l'emporte sur une proposition pour le même article.
      const deja = liens.find(l => `${l.entiteType}:${l.entiteId}:${l.ficheCle}:${l.methode}` === cle)!;
      if (deja.statut === "proposé" && lien.statut === "automatique") Object.assign(deja, lien);
      return;
    }
    vus.add(cle);
    liens.push(lien);
  };
  // Le titre d'abord : la phrase la plus visible de l'article est celle qu'on garde.
  const ordonnes = [...candidats].sort((a, b) => Number(b.position === "titre") - Number(a.position === "titre"));
  for (const c of ordonnes) {
    if (c.methode !== "B" && c.methode !== "C" && c.methode !== "E") continue;
    const methode = c.methode as MethodeL3;
    const ficheCle = normalizeDoi(c.doi) ?? (c.openalex_id ? `openalex:${c.openalex_id}` : "");
    if (!ficheCle) continue;
    const enModeProposé = reglages.modes[methode] === "proposé";
    const nonMesure = methode === "C" && c.entite_type === "axe";
    const statut = enModeProposé || nonMesure ? "proposé" : "automatique";
    const motif = enModeProposé ? `méthode ${methode} en mode « proposé »` : nonMesure ? "méthode C sur un axe : non mesurée" : null;
    ajouter({ entiteType: c.entite_type, entiteId: c.entite_id, ficheCle, methode, statut, motif, candidat: c });
    if (methode === "B" || methode === "C") {
      for (const autre of lireEntites(c.autres_entites)) {
        if (autre.type === c.entite_type && autre.id === c.entite_id) continue;
        ajouter({
          entiteType: autre.type,
          entiteId: autre.id,
          ficheCle,
          methode,
          statut: "proposé",
          motif: methode === "B" ? "autre entité nommée dans la phrase" : "autre entité reconnue dans le passage",
          candidat: c,
        });
      }
    }
  }
  return liens;
}

/** Les DOI que l'enregistrement des candidats lirait dans OpenAlex, sans aucune fiche en base. */
export function doisDesCandidats(candidats: readonly Candidat[]): string[] {
  const dois = new Set<string>();
  for (const c of candidats) {
    if (c.methode === "A") {
      const r = rapportDe(c);
      if (r?.doi) dois.add(r.doi);
    }
  }
  const sansReglage: Reglages = { budgetJourUsd: 0, modes: { A: "automatique", B: "automatique", C: "automatique", E: "automatique" } };
  for (const l of liensDemandes(candidats, sansReglage)) if (!l.ficheCle.startsWith("openalex:")) dois.add(l.ficheCle);
  return [...dois].sort();
}

/**
 * Fait tourner le pilote sur une entité et enregistre ses candidats. Le pilote garde ses réponses
 * 24 heures : après un passage sur la page du pilote, l'enregistrement ne coûte presque rien.
 */
export async function enregistrerCandidats(entite: { type: TypeEntite; id: number }, opts: OptionsCandidats): Promise<ResultatCandidats> {
  const openalex = opts.openalex ?? getOpenAlexClient();
  const date = (opts.now?.() ?? new Date()).toISOString().slice(0, 10);
  const lotId = await withMysqlConnection(conn =>
    creerLot(conn, { nature: opts.nature ?? "entite", entiteType: entite.type, entiteId: entite.id, userId: opts.userId, note: null })
  );
  const meter: OpenAlexMeter = { calls: 0, costUsd: 0 };
  const comptes: Record<string, number> = {
    candidats: 0,
    fiches_creees: 0,
    dois_introuvables: 0,
    articles_sans_doi: 0,
    liens_automatiques: 0,
    liens_proposes: 0,
    liens_deja_la: 0,
    propositions_devenues_automatiques: 0,
  };
  let coutPilote = 0;
  let appelsPilote = 0;
  return withMysqlConnection(async conn => {
    const journal = new Journal(conn, lotId);
    try {
      const resultat = await lancerPilote(
        { type: entite.type, id: entite.id, maxAppelsOpenAlex: opts.maxAppelsOpenAlex },
        { lire: opts.lire ?? lecteurDuSite, openalex, ...opts.pilote }
      );
      coutPilote = resultat.coutOpenAlexUsd;
      appelsPilote = resultat.appelsOpenAlex;
      comptes.candidats = resultat.candidats.length;
      await conn.query("UPDATE litterature_lots SET note = ? WHERE id = ?", [`${resultat.entite.nom} : ${resultat.methodes.map(m => `${m.methode} ${m.etat} (${m.candidats})`).join(", ")}`.slice(0, 1000), lotId]);
      const reglages = await lireReglages(conn);
      const index = await indexDesFiches(conn);

      // A : comme l'application en masse.
      const rapports = resultat.candidats.filter(c => c.methode === "A").map(rapportDe).filter((r): r is Rapport => r !== null);
      const demandes = liensDemandes(resultat.candidats, reglages);

      // Les articles sans fiche : lus dans OpenAlex (un appel par lot de 100 DOI), puis créés.
      const doisSansFiche = new Set<string>();
      for (const r of rapports) if (r.doi && !index.parDoi.has(r.doi) && !(r.referenceQid && index.parQid.has(r.referenceQid))) doisSansFiche.add(r.doi);
      for (const l of demandes) {
        if (l.ficheCle.startsWith("openalex:")) continue;
        if (!index.parDoi.has(l.ficheCle)) doisSansFiche.add(l.ficheCle);
      }
      if (doisSansFiche.size) {
        const { works } = await openalex.getWorksByDoi([...doisSansFiche].sort(), { access: "reserved", meter, select: CHAMPS_FICHE });
        for (const doi of [...doisSansFiche].sort()) {
          const work = works.get(doi);
          if (!work) {
            comptes.dois_introuvables += 1;
            await journal.noter("introuvable", "doi", doi, "DOI inconnu d'OpenAlex : aucune fiche créée, aucun lien.");
            continue;
          }
          const fiche = await ficheDepuisOpenAlex(conn, work, { methode: demandes.find(l => l.ficheCle === doi)?.methode ?? "A", lotId, userId: opts.userId, index, journal, date });
          if (fiche?.creee) comptes.fiches_creees += 1;
        }
      }

      if (rapports.length) {
        const etat = await etatDesCouples(conn, [...new Set(rapports.map(r => r.plantId))]);
        await poserLiensA(conn, rapports, { lotId, date, mode: reglages.modes.A, index, ...etat, journal, comptes });
      }

      await poserLiensBCE(conn, demandes, { lotId, index, journal, comptes });

      await journal.noter(
        "fin",
        "lot",
        null,
        `${comptes.candidats} candidats ; ${comptes.liens_automatiques} liens automatiques, ${comptes.liens_proposes} proposés, ${comptes.liens_deja_la} déjà là ; ${comptes.fiches_creees} fiches créées.`
      );
      await journal.vider();
      const coutUsd = coutPilote + meter.costUsd;
      await finirLot(conn, lotId, { etat: "fini", comptes, coutUsd, appels: appelsPilote + meter.calls });
      return {
        lotId,
        entite: { type: resultat.entite.type, id: resultat.entite.id, nom: resultat.entite.nom },
        comptes,
        coutUsd,
        appelsOpenAlex: appelsPilote + meter.calls,
        journal: journal.lignes,
        methodes: resultat.methodes,
      };
    } catch (err) {
      await journal.noter("erreur", "lot", null, err instanceof Error ? err.message : String(err)).catch(() => undefined);
      await journal.vider().catch(() => undefined);
      await finirLot(conn, lotId, { etat: "échec", comptes, coutUsd: coutPilote + meter.costUsd, appels: appelsPilote + meter.calls, note: err instanceof Error ? err.message : String(err) });
      throw err;
    }
  });
}

async function poserLiensBCE(
  conn: PoolConnection,
  demandes: readonly LienAPoser[],
  ctx: { lotId: number; index: Awaited<ReturnType<typeof indexDesFiches>>; journal: Journal; comptes: Record<string, number> }
): Promise<void> {
  const { comptes } = ctx;
  for (const lien of demandes) {
    const ficheId = lien.ficheCle.startsWith("openalex:") ? undefined : ctx.index.parDoi.get(lien.ficheCle);
    if (ficheId === undefined) {
      if (lien.ficheCle.startsWith("openalex:")) comptes.articles_sans_doi += 1;
      continue;
    }
    const c = lien.candidat;
    const [deja] = await requete(
      conn,
      "SELECT * FROM litterature_liens WHERE entite_type = ? AND entite_id = ? AND entite_id2 = 0 AND bibliography_entry_id = ? AND methode = ?",
      [lien.entiteType, lien.entiteId, ficheId, lien.methode]
    );
    const extrait = c.extrait ? c.extrait.slice(0, LONGUEUR_MAX_EXTRAIT) : null;
    if (deja) {
      const etaitUneProposition = deja.statut === "proposé" && String(deja.motif ?? "").startsWith("autre entité");
      if (lien.statut === "automatique" && etaitUneProposition && lien.motif === null) {
        await conn.query(
          "INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine, import_id) VALUES ('litterature_liens', ?, NULL, ?, ?, 'lot L3', NULL)",
          [deja.id, JSON.stringify(deja), `Proposition devenue automatique : passage de l'entité elle-même (lot ${ctx.lotId})`]
        );
        await conn.query(
          "UPDATE litterature_liens SET statut = 'automatique', motif = NULL, extrait = ?, position = ?, autres_entites = ?, detail = ?, lot_id = ?, modifie_le = CURRENT_TIMESTAMP WHERE id = ?",
          [extrait, c.position || null, c.autres_entites || null, c.detail_source.slice(0, 2000) || null, ctx.lotId, deja.id]
        );
        comptes.propositions_devenues_automatiques += 1;
        await ctx.journal.noter("devenu automatique", "lien", String(deja.id), `${lien.entiteType} ${lien.entiteId} ↔ fiche ${ficheId} (${lien.methode})`);
      } else {
        comptes.liens_deja_la += 1;
      }
      continue;
    }
    await conn.query(
      `INSERT INTO litterature_liens (entite_type, entite_id, entite_id2, bibliography_entry_id, methode, source, relation, extrait, position, autres_entites, acces_ouvert, licence, statut, motif, detail, lot_id, cout_usd)
       VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        lien.entiteType,
        lien.entiteId,
        ficheId,
        lien.methode,
        SOURCE_DE[lien.methode],
        RELATION_DE[lien.methode],
        extrait,
        c.position ? c.position.slice(0, 60) : null,
        c.autres_entites || null,
        accesOuvert(c.acces_ouvert),
        c.licence ? c.licence.slice(0, 100) : null,
        lien.statut,
        lien.motif,
        c.detail_source ? c.detail_source.slice(0, 2000) : null,
        ctx.lotId,
        Number((c.cout_openalex_usd || 0).toFixed(6)),
      ]
    );
    if (lien.statut === "automatique") comptes.liens_automatiques += 1;
    else comptes.liens_proposes += 1;
  }
}
