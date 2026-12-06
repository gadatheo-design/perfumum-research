import { useMemo } from "react";
import { useAllMolecules } from "@/hooks/useAllPages";
import { trpc } from "@/lib/trpc";
import { RecipeNetworkGraph } from "@/components/charts/RecipeNetworkGraph";
import { buildRecipeNetwork } from "@/lib/recipeNetwork";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertCircle } from "lucide-react";
import { Breadcrumbs } from "@/components/Breadcrumbs";

export function RecipeNetworkPage() {
  const { data: recettes, isLoading: loadingRecettes } = trpc.recettes?.list.useQuery();
  const { data: molecules, isLoading: loadingMolecules } = useAllMolecules();

  const isLoading = loadingRecettes || loadingMolecules;

  // Préparer les données pour le graphe
  const { nodes, links } = useMemo(() => {
    if (!recettes || !molecules) {
      return { nodes: [], links: [] };
    }
    return buildRecipeNetwork(recettes, molecules);
  }, [recettes, molecules]);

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

  if (!recettes || !molecules) {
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
          {/* Lot E0, 06.12.2026 : dire d'où viennent les liens (voir lib/recipeNetwork.ts). */}
          <div
            role="note"
            className="mb-4 flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <p>
              <strong>Liens de démonstration.</strong> Les recettes et les molécules viennent de la base ; les liens
              entre elles sont tirés au hasard à chaque affichage et ne décrivent pas la composition des recettes.
            </p>
          </div>
          <RecipeNetworkGraph nodes={nodes} links={links} />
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
              détaillées (nom, type, nombre d'utilisations).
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
            Note : Pour des raisons de performance, ce graphe affiche un maximum de 100 nœuds 
            et 200 liens. Si vous avez plus de données, seul un échantillon est affiché.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
