/**
 * Lot L3 : les données des tests des liens de littérature. Aucune donnée réelle de Ted : des
 * plantes et des molécules inventées, qui portent les identifiants publics (Wikidata, InChIKey)
 * des réponses enregistrées du pilote (server/test-support/pilote/reponses/).
 *
 * La lecture de LOTUS rejoue la réponse enregistrée de Wikidata pour Boswellia sacra (Q133964,
 * 150 énoncés). Quatre molécules de la base s'y rapprochent : le limonène et le linalol par leur
 * identifiant Wikidata, l'acide élémolique et l'α-pinène par leur InChIKey.
 */
import path from "node:path";

export const DOSSIER_LITTERATURE = import.meta.dirname;

export const QID_BOSWELLIA = "Q133964";
export const LIMITE_ENREGISTREE = 150;

export const MOLECULES_LOTUS = [
  { cle: "limonene", nom: "Limonène (essai L3)", qid: "Q278809", inchikey: "XMGQYMWWDOXHJM-UHFFFAOYSA-N" },
  { cle: "linalol", nom: "Linalol (essai L3)", qid: "Q410932", inchikey: "CDOSHBSSFJOMGT-UHFFFAOYSA-N" },
  { cle: "elemolique", nom: "Acide élémolique (essai L3)", qid: null, inchikey: "NBSBUIQBEPROBM-VGYIVZNUSA-N" },
  { cle: "pinene", nom: "α-Pinène (essai L3)", qid: null, inchikey: "GRWFGVWFFZKLTI-UHFFFAOYSA-N" },
] as const;

/** Le DOI de LOTUS qui a déjà sa fiche dans la base de test (écrit avec son préfixe, en majuscules). */
export const DOI_DEJA_EN_BASE = "10.1055/s-2006-962745";

/** Les DOI lus dans OpenAlex par « Appliquer », dans l'ordre de la demande enregistrée. */
export const DOIS_A_LIRE = ["10.1016/j.fitote.2020.104694", "10.1080/10286020.2010.548808", "10.1080/10412905.1991.9700500"];

export const ENREGISTREMENT_LOT_DOI = path.join(DOSSIER_LITTERATURE, "openalex-lot-doi-lotus.json");

/** Un enregistrement du lot de DOI par passage du pilote (« Enregistrer les candidats »). */
export const enregistrementDuPassage = (type: string, id: number) => path.join(DOSSIER_LITTERATURE, `openalex-lot-doi-${type}-${id}.json`);
