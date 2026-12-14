/**
 * « Afficher la suite » d'une liste rendue par pages (lot L3, 14.12 : les couples
 * plante–molécule). Dit combien de lignes sont affichées sur le total, et demande la page
 * suivante au serveur.
 */
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function SuiteDeLaListe({
  affiches,
  total,
  aSuite,
  chargement,
  onSuite,
  libelle = "Afficher la suite",
}: {
  affiches: number;
  total: number;
  aSuite: boolean;
  chargement: boolean;
  onSuite: () => void;
  libelle?: string;
}) {
  if (!aSuite) return null;
  return (
    <div className="flex flex-col items-center gap-2 py-4">
      <p className="text-sm text-muted-foreground">
        {affiches.toLocaleString("fr-FR")} affichés sur {total.toLocaleString("fr-FR")}
      </p>
      <Button variant="outline" onClick={onSuite} disabled={chargement}>
        {chargement && <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden />}
        {libelle}
      </Button>
    </div>
  );
}

/** `getNextPageParam` des procédures qui rendent une page (`nextOffset`). */
export const pageSuivante = (page: { nextOffset: number | null }) => page.nextOffset ?? undefined;
