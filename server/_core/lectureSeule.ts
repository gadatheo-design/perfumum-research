/**
 * Lot X1 : le site d'essai en lecture seule (`SITE_LECTURE_SEULE=1`). Toute mutation est refusée avant
 * d'exécuter quoi que ce soit, rien ne s'écrit au démarrage ni à la connexion, et chaque page porte un
 * bandeau. Sans la variable, rien ne change.
 *
 * C'est un garde-fou, pas la protection : celle-ci est le compte de base en lecture seule du site
 * d'essai (docs/DEPLOIEMENT.md).
 */
import { MARQUE_DES_VOCABULAIRES } from "../../shared/vocabulaires";
import { isAccessGateEnabled } from "./accessGate";

export const MESSAGE_LECTURE_SEULE = "Site d'essai en lecture seule";
export const BANDEAU_LECTURE_SEULE = "Site d'essai — données réelles en lecture seule — branche X1";
export const META_LECTURE_SEULE = "perfumum-lecture-seule";

export const siteEnLectureSeule = (): boolean => process.env.SITE_LECTURE_SEULE === "1";

/**
 * Les marques du site d'essai qui manquent : la lecture seule, la porte d'accès. Le jeu local privé
 * (./jeuLocal.ts) ne se charge que si aucune ne manque.
 */
export const marquesManquantes = (): string[] => [...(siteEnLectureSeule() ? [] : ["SITE_LECTURE_SEULE=1"]), ...(isAccessGateEnabled() ? [] : ["SITE_ACCESS_PASSWORD"])];

/** Le bandeau dit aussi ce qu'un site d'essai ouvre en plus : le jeu local privé, les vocabulaires externes. */
export const texteDuBandeau = (): string => `${BANDEAU_LECTURE_SEULE}${marquesManquantes().length ? "" : `${process.env.JEU_LOCAL_PRIVE?.trim() ? " + jeu local privé" : ""}${process.env.VOCABULAIRES_EXTERNES?.trim() ? ` + ${MARQUE_DES_VOCABULAIRES}` : ""}`}`;

/** La page HTML du site, avec la balise que le bandeau lit ; inchangée sans la variable. */
export function pageAvecBandeau(html: string): string {
  return siteEnLectureSeule() ? html.replace("</head>", `  <meta name="${META_LECTURE_SEULE}" content="${texteDuBandeau()}" />\n  </head>`) : html;
}
