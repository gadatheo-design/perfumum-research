/**
 * Lot S1 : la fiche d'un énoncé (/enonces/:id).
 *
 * La même carte que le volet (CarteEnonce) : pour un visiteur, ce qu'un énoncé public montre
 * (enonces.carte) ; pour l'administration, la carte complète, énoncés non publics compris. L'en-tête,
 * le pied de page et le fil d'Ariane sont ceux du site, une fois (WithLayout) ; la page donne son
 * fil : Accueil › Projet et sources › Énoncés du projet › la clé courte.
 */
import { Link, useParams } from "wouter";
import { ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ContenuDeLaCarte, useCarteEnonce } from "@/components/CarteEnonce";
import { Explorateur } from "@/components/Explorateur";
import { useBreadcrumbSegments } from "@/contexts/BreadcrumbContext";
import { cleCourte } from "@shared/enonces";

export default function EnoncePage() {
  const id = Number(useParams<{ id: string }>().id);
  const valide = Number.isSafeInteger(id) && id > 0;
  const { carte, isLoading } = useCarteEnonce(valide ? id : null);
  const cle = carte ? cleCourte(carte.enonce.cle) : null;

  useBreadcrumbSegments(
    cle
      ? [
          { label: "Projet et sources", path: "/rubriques/projet-et-sources" },
          { label: "Énoncés du projet", path: "/enonces" },
          { label: cle, path: `/enonces/${id}` },
        ]
      : null,
    [cle, id]
  );

  if (!valide || (!isLoading && !carte)) {
    return (
      <div className="container py-12 text-center">
        <ScrollText className="h-12 w-12 mx-auto text-muted-foreground mb-4" aria-hidden="true" />
        <h1 className="text-xl font-semibold mb-2">Énoncé introuvable</h1>
        <p className="text-muted-foreground mb-4">Cet énoncé n'existe pas, ou il n'est pas public.</p>
        <Link href="/enonces">
          <Button variant="outline">Tous les énoncés du projet</Button>
        </Link>
      </div>
    );
  }
  return (
    <div className="container py-8 max-w-4xl space-y-6" data-page="enonce">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">Énoncé {cle}</h1>
        <p className="text-sm text-muted-foreground">
          Une affirmation de recherche du projet, tirée des notes de Ted.{" "}
          <Link href="/enonces" className="text-primary hover:underline">
            Tous les énoncés
          </Link>
        </p>
      </header>
      <ContenuDeLaCarte key={id} id={id} />
      {/* Lot X1 : l'explorateur relationnel. */}
      {carte && <Explorateur type="énoncé" id={id} />}
    </div>
  );
}
