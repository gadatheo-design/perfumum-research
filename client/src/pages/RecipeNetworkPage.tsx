import { useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { RecipeNetworkGraph } from "@/components/charts/RecipeNetworkGraph";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertCircle, Info } from "lucide-react";
import { Breadcrumbs } from "@/components/Breadcrumbs";

export function RecipeNetworkPage() {
  // Suite du 06.12 : le graphe vient de la composition enregistrée dans la base
  // (recette.getNetwork, shared/recipeNetwork.ts), plus de liens tirés au hasard.
  const { data: network, isLoading } = trpc.recette.getNetwork.useQuery();

  // d3 écrit dans les nœuds et les liens qu'il reçoit (positions, références) :
  // il travaille sur une copie, pas sur le cache des requêtes.
  const { nodes, links } = useMemo(
    () => ({
      nodes: (network?.nodes ?? []).map(node => ({ ...node })),
      links: (network?.links ?? []).map(link => ({ ...link })),
    }),
    [network]
  );

  if (isLoading) {
    return (
      <div className="container py-8">
      <Breadcrumbs />
        <Card>
          <CardHeader>
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-4 w-96 mt-2" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-[800px] w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!network) {
    return (
      <div className="container py-8">
        <Card className="border-destructive">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <AlertCircle className="h-5 w-5" />
              Erreur de chargement
            </CardTitle>
            <CardDescription>
              Impossible de charger les données du graphe
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="container py-8">
      <Card>
        <CardHeader>
          <CardTitle className="text-3xl">Graphe de Réseau des Recettes</CardTitle>
          <CardDescription>
            Visualisation interactive des connexions entre recettes et molécules. 
            Les recettes (vert) sont connectées aux molécules (bleu) qu'elles contiennent.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Lot E0, 06.12.2026 : dire d'où viennent les liens (voir shared/recipeNetwork.ts). */}
          <div
            role="note"
            className="mb-4 flex items-start gap-2 rounded-md border border-sky-500/40 bg-sky-500/10 p-3 text-sm"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
            <div className="space-y-1">
              <p>
                <strong>Liens importés de la base.</strong> Chaque lien est une ligne de composition d'une recette,
                lue dans les tables <code>molecules_recettes</code> ({network.bySource.molecules_recettes} liens) et{" "}
                <code>recette_molecules</code> ({network.bySource.recette_molecules} liens de plus, pour les couples
                que la première ne connaît pas), réunies comme sur la fiche de la recette. L'épaisseur du trait suit
                la proportion quand elle est enregistrée.
              </p>
              <p>
                {network.withComposition.recettes} recette{network.withComposition.recettes > 1 ? "s" : ""} sur{" "}
                {network.totalRecettes} {network.withComposition.recettes > 1 ? "ont" : "a"} une composition
                enregistrée ({network.withComposition.liens} liens, {network.withComposition.molecules} molécules). Le
                graphe en montre {network.shown.recettes}, dans l'ordre de leur identifiant, avec{" "}
                {network.shown.molecules} molécule{network.shown.molecules > 1 ? "s" : ""} et {network.shown.liens}{" "}
                lien{network.shown.liens > 1 ? "s" : ""} : au plus {network.maxNodes} nœuds et {network.maxLinks} liens.
              </p>
            </div>
          </div>
          {nodes.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              Aucune composition de recette n'est enregistrée dans la base : le graphe n'a rien à montrer.
            </p>
          ) : (
            <RecipeNetworkGraph nodes={nodes} links={links} />
          )}
        </CardContent>
      </Card>

      {/* Informations complémentaires */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="text-xl">Comment utiliser ce graphe</CardTitle>
        </CardHeader>
        <CardContent className="prose prose-sm max-w-none dark:prose-invert">
          <p>
            Ce graphe de réseau permet de visualiser les relations complexes entre les recettes 
            et les molécules qui les composent. Chaque nœud représente soit une recette (vert), 
            soit une molécule (bleu).
          </p>
          
          <h4 className="font-semibold mt-4">Interactions :</h4>
          <ul className="space-y-2">
            <li>
              <strong>Glisser-déposer</strong> : Cliquez et faites glisser un nœud pour le 
              repositionner. Les autres nœuds s'ajusteront automatiquement.
            </li>
            <li>
              <strong>Zoom</strong> : Utilisez la molette de la souris ou les boutons de zoom 
              pour agrandir ou réduire la vue.
            </li>
            <li>
              <strong>Survol</strong> : Passez la souris sur un nœud pour voir ses informations 
              détaillées (nom, type et, pour une molécule, nombre de recettes de la base qui l'emploient).
            </li>
            <li>
              <strong>Réinitialiser</strong> : Cliquez sur le bouton de réinitialisation pour 
              revenir à la vue par défaut.
            </li>
          </ul>

          <h4 className="font-semibold mt-4">Interprétation :</h4>
          <ul className="space-y-2">
            <li>
              Les <strong>molécules centrales</strong> (avec beaucoup de connexions) sont les 
              plus utilisées dans vos recettes?.
            </li>
            <li>
              Les <strong>clusters</strong> (groupes de nœuds proches) indiquent des familles 
              de recettes partageant des molécules similaires.
            </li>
            <li>
              Les <strong>nœuds isolés</strong> représentent des recettes ou molécules uniques, 
              peu connectées au reste du réseau.
            </li>
          </ul>

          <p className="mt-4 text-muted-foreground text-xs">
            Note : Pour des raisons de performance, ce graphe affiche un maximum de {network.maxNodes} nœuds
            et {network.maxLinks} liens. Une recette y entre avec toute sa composition, ou pas du tout ; au-delà,
            seul un échantillon est affiché (voir l'encart au-dessus du graphe).
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
