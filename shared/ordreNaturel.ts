/**
 * Ordre alphabétique naturel (lot P).
 *
 * La base trie par codes de caractères (collation utf8mb4_bin) : les
 * majuscules passent avant les minuscules, « Éthanol » après « zingérone »,
 * et « α-pinène » après « z ». L'ordre naturel ne tient compte ni de la
 * casse ni des accents, lit les nombres comme des nombres (« C2 » avant
 * « C10 ») et classe une lettre grecque à son nom : « α-pinène » se range
 * à « alpha-pinène ».
 *
 * Deux mises en œuvre du même ordre :
 *   - ici, pour les listes triées en mémoire (serveur ou navigateur) ;
 *   - server/db/ordreNaturel.ts, pour un `ORDER BY` (MySQL 8 et TiDB).
 */

/** Lettres grecques des noms de molécules, et le nom auquel elles se classent. */
export const LETTRES_GRECQUES: readonly (readonly [string, string])[] = [
  ["α", "alpha"],
  ["β", "beta"],
  ["γ", "gamma"],
  ["δ", "delta"],
  ["Δ", "delta"],
  ["ε", "epsilon"],
  ["ω", "omega"],
];

/** Texte tel qu'il se classe : lettres grecques remplacées par leur nom. */
export function cleNaturelle(text: string | null | undefined): string {
  let key = text ?? "";
  for (const [letter, name] of LETTRES_GRECQUES) key = key.replaceAll(letter, name);
  return key;
}

const collator = new Intl.Collator("fr", { sensitivity: "base", numeric: true, ignorePunctuation: false });

/** Compare deux textes dans l'ordre alphabétique naturel. */
export function comparerNaturel(a: string | null | undefined, b: string | null | undefined): number {
  return collator.compare(cleNaturelle(a), cleNaturelle(b));
}

/** Minuscules sans accents, lettres grecques à leur nom : pour chercher sans tenir compte de la casse ni des accents. */
export function sansAccents(text: string | null | undefined): string {
  return cleNaturelle(text)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}
