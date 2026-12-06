/**
 * Texte d'une liste de terpènes lue dans une colonne JSON
 * (`cannabis_landraces.dominant_terpenes`).
 *
 * Le pilote MySQL rend une colonne JSON déjà lue : selon ce qui a été
 * enregistré, la valeur est un texte, une liste de noms, une liste d'objets
 * ou un objet « nom → valeur ». Les pages l'affichaient telle quelle, et
 * React refuse d'afficher un objet : /landraces plantait (lot E0).
 *
 * La fonction ne fait que mettre en forme : elle n'interprète pas les
 * nombres (0.45 reste « 0.45 », sans unité devinée) et n'écarte rien.
 */

const NAME_KEYS = ["name", "terpene", "terpene_name", "terpeneName", "label", "nom"] as const;
const AMOUNT_KEYS = ["percentage", "percent", "pourcentage", "concentration", "value", "valeur"] as const;

function isScalar(value: unknown): value is string | number {
  return (typeof value === "string" && value.trim() !== "") || (typeof value === "number" && Number.isFinite(value));
}

function withAmount(name: string, amount: unknown): string {
  return isScalar(amount) ? `${name} (${amount})` : name;
}

function formatItem(item: unknown): string {
  if (isScalar(item)) return String(item).trim();
  if (item === null || typeof item !== "object") return "";
  if (Array.isArray(item)) return item.map(formatItem).filter(Boolean).join(" ");

  const record = item as Record<string, unknown>;
  const nameKey = NAME_KEYS.find(key => isScalar(record[key]));
  // Forme inconnue : on la montre telle qu'elle est plutôt que de la taire.
  if (!nameKey) return JSON.stringify(item);
  const amountKey = AMOUNT_KEYS.find(key => isScalar(record[key]));
  return withAmount(String(record[nameKey]).trim(), amountKey ? record[amountKey] : undefined);
}

export function formatTerpeneList(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") {
    const text = value.trim();
    // Du JSON resté en texte (colonne TEXT, ou valeur enregistrée deux fois).
    if (/^[[{]/.test(text)) {
      try {
        return formatTerpeneList(JSON.parse(text));
      } catch {
        return text;
      }
    }
    return text;
  }
  if (Array.isArray(value)) return value.map(formatItem).filter(Boolean).join(", ");
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([name, amount]) => withAmount(name, amount))
      .join(", ");
  }
  return formatItem(value);
}
