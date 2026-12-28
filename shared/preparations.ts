/** Les catégories d'une préparation (raw_materials.category), en clair ; une valeur inconnue se dit telle quelle. */
const NOMS: Readonly<Record<string, string>> = {
  huile_essentielle: "huile essentielle",
  absolue: "absolue",
  concrete: "concrète",
  resinoid: "résinoïde",
  teinture: "teinture",
  co2_extract: "extrait au CO2",
  hydrolat: "hydrolat",
  beurre: "beurre",
  cire: "cire",
  oleoresine: "oléorésine",
  infusion: "infusion",
  maceration: "macération",
  distillat: "distillat",
  accord_olfactif: "accord olfactif",
  molecule_isolee: "molécule isolée",
  matiere_animale: "matière animale",
  autre: "autre",
};
export const nomDeCategorie = (valeur: string): string => NOMS[valeur] ?? valeur;
