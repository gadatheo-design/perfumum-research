/**
 * Lots R4 et X1 : les témoins d'une figure, en liste, avec leurs commandes de lecture (exclure du calcul,
 * masquer). La même liste sous le portrait et dans l'explorateur.
 */
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { pluriel } from "@/components/DessinSvg";
import type { Commande, TemoinLu } from "@shared/dessin";

export function ListeDesTemoins({ temoins, commander }: { temoins: TemoinLu[]; commander: (c: Commande) => void }) {
  if (!temoins.length) return null;
  return (
    <details className="text-sm" data-liste-des-temoins>
      <summary className="cursor-pointer">La liste des {pluriel(temoins.length, "témoin")} : exclure du calcul, masquer</summary>
      <ul className="mt-2 divide-y">
        {temoins.map(t => (
          <li key={t.temoin.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1" data-temoin-liste={t.temoin.id}>
            <span className="text-xs text-muted-foreground w-12">{t.temoin.annee ?? "s. d."}</span>
            <Link href={t.temoin.adresse} className={`text-primary hover:underline ${t.exclu ? "line-through" : ""}`}>
              {t.temoin.titre}
            </Link>
            <span className="text-xs text-muted-foreground">
              {pluriel(t.marques, "marque")}
              {t.temoin.traite && ` · en traite (${t.temoin.traite})`}
              {t.masque && " · masqué, compté"}
            </span>
            <span className="ml-auto flex flex-wrap gap-1">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                data-exclure-temoin={t.temoin.id}
                onClick={() => commander({ action: t.exclu ? "reinclure" : "exclure", cible: { genre: "temoin", id: t.temoin.id } })}
              >
                {t.exclu ? "réinclure" : "exclure du calcul"}
              </Button>
              <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => commander({ action: t.masque ? "demasquer" : "masquer", cible: { genre: "temoin", id: t.temoin.id } })}>
                {t.masque ? "démasquer" : "masquer"}
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
