/**
 * Exceptions du test « aucun lien du site ne passe par une redirection »
 * (server/liens-rediriges.test.ts, lot E, étape 7).
 */

/**
 * Ce que le test laisse passer. `adresse` absente : tout le fichier.
 * Une exception qui ne sert plus fait échouer le test.
 */
export const EXCEPTIONS: { fichier: string; adresse?: string; raison: string }[] = [
  {
    fichier: "client/src/config/redirections.json",
    raison: "la table des redirections elle-même : elle nomme chaque adresse quittée, par construction",
  },
  {
    fichier: "client/src/pages/Journal.tsx",
    adresse: "/compare-molecules-advanced",
    raison: "texte daté du journal (01.12.2025) : il dit à quelle adresse la page a été créée ce jour-là ; ce n'est pas un lien",
  },
  {
    fichier: "client/src/components/DynamicBreadcrumb.tsx",
    raison: "table du fil d'Ariane, écrite à la main : elle est refaite à partir du tableur au point d de l'étape 7, et cette exception part avec elle",
  },
];
