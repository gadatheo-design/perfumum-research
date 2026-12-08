/**
 * Réponse publique d'une procédure qui sert aussi l'administration (lot D0).
 *
 * Quand une page publique et une page d'administration appellent la même
 * procédure, elle reste publique, mais sa réponse perd ses champs réservés
 * dès que l'appelant n'est pas administrateur. L'administrateur reçoit la
 * réponse entière : une seule procédure, deux vues.
 *
 * La liste des champs sensibles est tenue dans
 * server/test-support/champs-sensibles.ts ; le test
 * server/champs-sensibles.test.ts échoue si une procédure publique en laisse
 * sortir un.
 */
type Account = { role?: string | null } | null | undefined;

export function isAdminAccount(user: Account): boolean {
  return user?.role === "admin";
}

const normalize = (name: string) => name.replace(/_/g, "").toLowerCase();

/**
 * Copie de `value` sans les champs nommés, à toute profondeur. Les noms sont
 * comparés sans casse ni « _ » : `batchNumber` et `batch_number` sont le même
 * champ. Dates et tampons sont rendus tels quels.
 */
export function withoutFields<T>(value: T, fields: readonly string[]): T {
  const hidden = new Set(fields.map(normalize));
  const visit = (current: unknown): unknown => {
    if (current === null || typeof current !== "object") return current;
    if (current instanceof Date || Buffer.isBuffer(current)) return current;
    if (Array.isArray(current)) return current.map(visit);
    return Object.fromEntries(
      Object.entries(current as Record<string, unknown>)
        .filter(([key]) => !hidden.has(normalize(key)))
        .map(([key, item]) => [key, visit(item)])
    );
  };
  return visit(value) as T;
}

/** La réponse entière pour un administrateur, sans les champs réservés sinon. */
export function publicView<T>(user: Account, value: T, reservedFields: readonly string[]): T {
  return isAdminAccount(user) ? value : withoutFields(value, reservedFields);
}

/**
 * Champs de stock d'un échantillon de plante (`plant_samples`) : lot,
 * quantités, emplacement, prix, fournisseur. Le reste de l'échantillon
 * (identifiant, partie de la plante, état, année de récolte, qualité) est
 * affiché par la fiche plante publique.
 */
export const PLANT_SAMPLE_STOCK_FIELDS = [
  "batchNumber",
  "initialQuantity",
  "currentQuantity",
  "storageLocation",
  "storageConditions",
  "purchasePrice",
  "pricePerUnit",
  "currency",
  "supplierId",
] as const;
