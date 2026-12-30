/**
 * L'échelle ABSORBE (lot D2a) : huit axes, ceux de la table `absorbe_profiles`, notés de 0 à 10.
 * C'est la seule liste : les pages et l'export la lisent, aucun ne la récrit.
 *
 * À ne pas confondre avec les « Sept registres olfactifs » (/methodologie/sept-registres), dont les
 * initiales forment le mot ABSORBE.
 */
export const AXES_ABSORBE = [
  { cle: "animalite", nom: "Animalité", description: "Notes animales, musquées, fécales" },
  { cle: "boise", nom: "Boisé", description: "Notes de bois, cèdre, santal" },
  { cle: "soufre", nom: "Soufré", description: "Notes sulfureuses, alliacées" },
  { cle: "oxyde", nom: "Oxydé", description: "Notes métalliques, rouille, fer" },
  { cle: "resineux", nom: "Résineux", description: "Notes de résine, pin, encens" },
  { cle: "balsamique", nom: "Balsamique", description: "Notes douces, vanillées, baumes" },
  { cle: "epice", nom: "Épicé", description: "Notes d'épices, poivre, cannelle" },
  { cle: "terreux", nom: "Terreux", description: "Notes de terre, minéral, pétrichor" },
] as const;

export type CleAbsorbe = (typeof AXES_ABSORBE)[number]["cle"];
export type ProfilAbsorbe = Partial<Record<CleAbsorbe, number | null>>;

/** La note d'un axe, ou null si le profil n'existe pas ou ne la porte pas : une absence n'est pas un 0. */
export const valeurAbsorbe = (profil: ProfilAbsorbe | undefined, cle: CleAbsorbe): number | null => profil?.[cle] ?? null;
