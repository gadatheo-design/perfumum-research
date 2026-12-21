/**
 * Lot N4c : le point d'entrée de deploy/nettoyage/n4c-propositions.mjs, compilé avec le serveur
 * (dist/n4c-propositions.js, `pnpm build:n4c`), comme le vérificateur de la base.
 *
 *     node deploy/nettoyage/n4c-propositions.mjs [--liste] [--json] [--entre=<premier>,<dernier>]
 *         N'ÉCRIT RIEN. Les propositions « nom contenu » qu'il écrirait, une par ligne, avec le
 *         texte du champ coupé à 120 caractères (pour Ted seul, dans le Shell), les paires déjà
 *         proposées, les binômes connus seulement par une fiche masquée, les champs plafonnés,
 *         les propositions en attente que la règle actuelle ne ferait plus (lot N4e) et la
 *         justesse de chaque méthode.
 *     node deploy/nettoyage/n4c-propositions.mjs --appliquer
 *         Écrit ces propositions dans rapprochements_proposes, statut « Candidate », dans une
 *         transaction. Relancé, il n'a plus rien à faire. Rien n'est accepté ni rejeté : Ted
 *         décide dans /admin/sources/rapprochements.
 *
 * La base visée est celle de DATABASE_URL ; son adresse n'est jamais affichée.
 * Code de sortie : 0, 1 sur une erreur, 2 pour une option inconnue ou sans DATABASE_URL.
 */
import { decrireNomContenu, proposerParNomContenu } from "./nomContenu";
import { lancerLeGenerateur } from "./scriptDesPropositions";

export { lireOptions } from "./scriptDesPropositions";

export const USAGE =
  "Usage : node deploy/nettoyage/n4c-propositions.mjs [--liste | --appliquer] [--json] [--entre=<premier>,<dernier>]";

export function main(argv: string[] = process.argv.slice(2), print: (ligne: string) => void = l => process.stdout.write(`${l}\n`)): Promise<number> {
  return lancerLeGenerateur(argv, print, USAGE, proposerParNomContenu, decrireNomContenu);
}
