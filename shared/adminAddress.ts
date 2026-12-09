/**
 * Les pages d'administration sont celles dont l'adresse est sous `/admin`
 * (lot D0). Une seule définition, lue par la garde du navigateur
 * (client/src/components/AdminGate.tsx) et par les tests.
 *
 * La comparaison ignore la casse, comme le fait wouter quand il cherche la
 * route d'une adresse : `/Admin/molecules` affiche la page de
 * `/admin/molecules`, donc doit passer par la même garde.
 */
export const ADMIN_PREFIX = "/admin";

export function isAdminAddress(address: string): boolean {
  const path = (address.split(/[?#]/, 1)[0] ?? "").toLowerCase();
  return path === ADMIN_PREFIX || path.startsWith(`${ADMIN_PREFIX}/`);
}
