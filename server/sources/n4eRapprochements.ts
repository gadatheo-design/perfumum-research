/**
 * Lot N4e : le point d'entrée de deploy/nettoyage/n4e-rapprochements.mjs, compilé avec le serveur
 * (dist/n4e-rapprochements.js, `pnpm build:n4e`). Il lance le générateur du lot L2, celui du
 * bouton « Proposer les rapprochements » de /admin/sources/rapprochements (identifiants Wikidata
 * et PubChem, puis noms et synonymes), corrigé au lot N4e : l'espèce d'abord.
 *
 *     node deploy/nettoyage/n4e-rapprochements.mjs [--liste] [--json] [--entre=<premier>,<dernier>]
 *         N'ÉCRIT RIEN. Une ligne par proposition qu'il écrirait (énoncé, champ, fiche visée,
 *         méthode, indice, texte du champ coupé à 120 caractères : pour Ted seul, dans le Shell) ;
 *         à part, les paires déjà proposées par statut, les clés qui ne désignent qu'une matière,
 *         une variété ou une fiche masquée, les champs plafonnés, et les propositions de ses
 *         méthodes en attente que la règle actuelle ne ferait plus, avec leur raison.
 *     node deploy/nettoyage/n4e-rapprochements.mjs --appliquer
 *         Écrit ces propositions, statut « Candidate », dans une transaction. Relancé, il n'a plus
 *         rien à faire. Rien n'est accepté ni rejeté : Ted décide dans /admin/sources/rapprochements.
 *
 * La base visée est celle de DATABASE_URL ; son adresse n'est jamais affichée.
 * Code de sortie : 0, 1 sur une erreur, 2 pour une option inconnue ou sans DATABASE_URL.
 */
import { decrireRapprochements, proposerRapprochements } from "./rapprochements";
import { lancerLeGenerateur } from "./scriptDesPropositions";

export const USAGE =
  "Usage : node deploy/nettoyage/n4e-rapprochements.mjs [--liste | --appliquer] [--json] [--entre=<premier>,<dernier>]";

export function main(argv: string[] = process.argv.slice(2), print: (ligne: string) => void = l => process.stdout.write(`${l}\n`)): Promise<number> {
  return lancerLeGenerateur(argv, print, USAGE, proposerRapprochements, decrireRapprochements);
}
