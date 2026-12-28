/**
 * Lot X1 : l'explorateur de relations en plein écran (/explorer?centre=plante:12&…). La même section que
 * sur les fiches, sans la fiche ; le centre est nommé en tête, avec un lien vers sa page. Sans centre
 * lisible dans l'adresse, on y entre par un nom (?q=), ou par une fiche.
 */
import { Link, useSearch } from "wouter";
import { ChercherUneGraphie } from "@/components/ChercherUneGraphie";
import { Explorateur } from "@/components/Explorateur";
import { trpc } from "@/lib/trpc";
import { adresseDUnObjet, libelleDUnObjet } from "@shared/objets";
import { demandeDeLaSelection, lireCentre, lireRecherche, lireSelection, type Selection } from "@shared/exploration";

function Centre({ centre }: { centre: Selection["centre"] }) {
  // La demande de l'explorateur, telle quelle : une seule requête pour les deux.
  const { data } = trpc.relations.sousGraphe.useQuery(demandeDeLaSelection(lireSelection(window.location.search, centre)), { retry: false, staleTime: 5 * 60_000, refetchOnWindowFocus: false });
  const nom = data?.centre.nom ?? `${libelleDUnObjet(centre.type)} ${centre.id}`;
  // Un lieu-période n'a pas de page : l'explorateur est sa seule vue.
  const page = adresseDUnObjet(centre.type, centre.id);
  return (
    <p className="text-lg" data-centre-de-l-explorateur>
      Autour de{" "}
      {page ? (
        <Link href={page} className="text-primary hover:underline font-medium">
          <bdi dir="auto">{nom}</bdi>
        </Link>
      ) : (
        <bdi dir="auto" className="font-medium">{nom}</bdi>
      )}{" "}
      <span className="text-sm text-muted-foreground">
        ({libelleDUnObjet(centre.type, 1, data?.centre.nature)}
        {!page && ", sans page"})
      </span>
    </p>
  );
}

export default function ExplorerPage() {
  useSearch();
  const centre = lireCentre(new URLSearchParams(window.location.search).get("centre"));
  return (
    <div className="container py-8">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold">Explorateur de relations</h1>
        {centre ? (
          <Centre centre={centre} />
        ) : (
          <p className="text-muted-foreground">
            L'explorateur part d'un objet. Cherchez-le par un de ses noms, ou ouvrez une{" "}
            <Link href="/plantes" className="text-primary hover:underline">
              plante
            </Link>
            , une{" "}
            <Link href="/molecules" className="text-primary hover:underline">
              molécule
            </Link>
            , un article de la{" "}
            <Link href="/bibliographie" className="text-primary hover:underline">
              bibliographie
            </Link>{" "}
            ou un{" "}
            <Link href="/enonces" className="text-primary hover:underline">
              énoncé
            </Link>
            , puis « Plein écran » dans la section « Explorer les relations ».
          </p>
        )}
      </header>
      {centre ? <Explorateur type={centre.type} id={centre.id} pleinEcran /> : <ChercherUneGraphie {...lireRecherche(window.location.search)} />}
    </div>
  );
}
