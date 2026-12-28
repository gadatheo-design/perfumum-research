/**
 * Lot X1 : le site d'essai en lecture seule (`SITE_LECTURE_SEULE=1`). Toute mutation est refusée avant
 * d'exécuter quoi que ce soit, rien ne s'écrit au démarrage ni à la connexion, et chaque page porte un
 * bandeau. Sans la variable, rien ne change.
 *
 * C'est un garde-fou, pas la protection : celle-ci est le compte de base en lecture seule du site
 * d'essai (docs/DEPLOIEMENT.md).
 */
export const MESSAGE_LECTURE_SEULE = "Site d'essai en lecture seule";
export const BANDEAU_LECTURE_SEULE = "Site d'essai — données réelles en lecture seule — branche X1";
/** Ajoutée au bandeau quand JEU_LOCAL_PRIVE est renseignée. */
export const MENTION_DU_JEU_LOCAL = " + jeu local privé";
export const META_LECTURE_SEULE = "perfumum-lecture-seule";

export const siteEnLectureSeule = (): boolean => process.env.SITE_LECTURE_SEULE === "1";

/** La page HTML du site, avec la balise que le bandeau lit ; inchangée sans la variable. */
export function pageAvecBandeau(html: string): string {
  if (!siteEnLectureSeule()) return html;
  const texte = `${BANDEAU_LECTURE_SEULE}${process.env.JEU_LOCAL_PRIVE?.trim() ? MENTION_DU_JEU_LOCAL : ""}`;
  return html.replace("</head>", `  <meta name="${META_LECTURE_SEULE}" content="${texte}" />\n  </head>`);
}
