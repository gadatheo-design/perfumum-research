import { useLayoutEffect } from "react";
import { Route, useLocation } from "wouter";
import { REDIRECTIONS, adresseRedirigee, type GroupeDeRedirections, type Redirection as LigneDeLaTable } from "@/lib/redirections";

/**
 * Le composant de redirection du site, le seul (lot E, étape 3).
 *
 * Il mène de l'adresse demandée à celle que donne la table
 * (`client/src/config/redirections.json`), en gardant les paramètres de
 * l'adresse, la chaîne de requête et l'ancre. Il remplace l'entrée
 * d'historique : « Précédent » ramène à la page d'avant, pas à l'adresse
 * redirigée, qui renverrait aussitôt ici.
 *
 * Aucune redirection ne s'écrit dans App.tsx : une adresse à rediriger se
 * déclare dans `docs/plan-du-site.tsv`, puis `pnpm redirections` refait la
 * table.
 */
export function Redirection({ ligne }: { ligne: LigneDeLaTable }) {
  const [, naviguer] = useLocation();

  // Avant l'affichage : rien ne s'affiche à l'adresse redirigée.
  useLayoutEffect(() => {
    naviguer(adresseRedirigee(ligne, window.location), { replace: true });
  }, [ligne, naviguer]);

  return null;
}

/**
 * Les routes d'un groupe de la table, à dérouler dans le `<Switch>` de
 * App.tsx : `{routesDeRedirection("fixes")}` en tête, avant toute page ;
 * `{routesDeRedirection("aParametre")}` à la fin, après toutes les pages.
 * Les tests lisent ces deux appels pour reconstituer l'ordre des routes
 * (server/test-support/client-routes.ts).
 */
export function routesDeRedirection(groupe: GroupeDeRedirections) {
  return REDIRECTIONS[groupe].map(ligne => (
    <Route key={ligne.de} path={ligne.de}>
      <Redirection ligne={ligne} />
    </Route>
  ));
}
