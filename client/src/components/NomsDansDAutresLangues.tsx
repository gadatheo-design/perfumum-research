/**
 * Lot M1 : sur une fiche plante, les mots du corpus qui la désignent (lexique.deLObjet) ; depuis le parcours 3
 * du lot X1, aussi sur la page d'une préparation. Sans mot,
 * rien ne s'affiche. Un mot qui désigne aussi autre chose le dit : un nom ne garantit pas une plante.
 */
import { Languages, TriangleAlert } from "lucide-react";
import { Link } from "wouter";
import { LienDuMot } from "@/components/MotDOrigine";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";
import type { TypeDObjetDesMots } from "@shared/lexique";

export function NomsDansDAutresLangues({ type = "plante", id }: { type?: TypeDObjetDesMots; id: number }) {
  const { data } = trpc.lexique.deLObjet.useQuery({ type, id }, { enabled: id > 0, retry: false, staleTime: 5 * 60_000 });
  if (!data?.length) return null;
  return (
    <Card className="mb-6" data-section="noms-dans-d-autres-langues">
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
          <Languages className="h-5 w-5" aria-hidden="true" />
          Noms dans d'autres langues <span className="text-sm font-normal text-muted-foreground">({data.length})</span>
        </CardTitle>
        <CardDescription>
          Relevés dans des sources, non relus par un spécialiste. Un nom ne garantit pas une plante.{" "}
          <Link href="/mots" className="text-primary hover:underline">
            Tous les mots
          </Link>
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {data.map(mot => (
            <li key={mot.cle} className="min-w-0 break-words">
              <LienDuMot mot={mot}>
                {mot.designeAussi.length > 0 && (
                  <span className="block text-sm" data-designe-aussi>
                    <TriangleAlert className="mr-1 inline h-4 w-4 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                    Désigne aussi autre chose : {mot.designeAussi.join(", ")}.
                  </span>
                )}
              </LienDuMot>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
