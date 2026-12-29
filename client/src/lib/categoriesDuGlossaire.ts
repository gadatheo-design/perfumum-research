/** Lot V1 : les catégories du glossaire, comptées dans les termes eux-mêmes. */
const NOMS: Record<string, string> = {
  propriete: "Propriété",
  methodologie: "Méthodologie",
  molecule: "Molécule",
  reaction: "Réaction",
  concept_perfumum: "Concept PERFUMUM",
};

/** « matière_première » → « Matière première ». */
export function nomDeCategorie(categorie: string | null): string {
  if (!categorie) return "Sans catégorie";
  const mots = categorie.replace(/_/g, " ");
  return NOMS[categorie] ?? mots.charAt(0).toUpperCase() + mots.slice(1);
}

/** Les catégories présentes, la plus fournie d'abord. */
export function compterParCategorie(termes: ReadonlyArray<{ category: string | null }>): Array<{ categorie: string; nom: string; nombre: number }> {
  const comptes = new Map<string, number>();
  for (const { category } of termes) if (category) comptes.set(category, (comptes.get(category) ?? 0) + 1);
  return [...comptes]
    .map(([categorie, nombre]) => ({ categorie, nom: nomDeCategorie(categorie), nombre }))
    .sort((a, b) => b.nombre - a.nombre || a.nom.localeCompare(b.nom, "fr"));
}
