/**
 * Lot S2 : ce que les deux recherches générales écrivent de la même façon — pourquoi une ligne est là, et
 * un mot du corpus.
 */
import { Graphie } from "@/components/MotDOrigine";
import type { MotDeLaRecherche } from "@shared/lexique";
import { direLaRaison, type RaisonDuResultat } from "@shared/raisonDuResultat";

/** Rien quand le nom affiché porte le mot : la ligne le montre déjà. */
export function PourquoiCeResultat({ raison }: { raison?: RaisonDuResultat | null }) {
  if (!raison) return null;
  return (
    <div className="text-xs text-muted-foreground break-words" data-pourquoi={raison.champ}>
      {direLaRaison(raison)}
    </div>
  );
}

/** Le contenu d'une ligne du groupe « Mots » ; le lien, ou le bouton, est à l'appelant. */
export function MotDuCorpus({ mot }: { mot: MotDeLaRecherche }) {
  return (
    <div className="min-w-0 flex-1 break-words">
      <div className="text-sm font-medium">
        <Graphie texte={mot.forme} langue={mot.langue.code} ecriture={mot.ecriture} className="text-base" />{" "}
        <span className="text-xs font-normal text-muted-foreground">
          {mot.translitteration && <>{mot.translitteration} · </>}
          {mot.langue.nom}
        </span>
      </div>
      {mot.designe.length > 0 && <div className="text-xs text-muted-foreground">peut désigner : {mot.designe.join(", ")}</div>}
      <div className="text-xs text-muted-foreground" data-pourquoi={mot.raison}>
        {mot.raison}
        {mot.precision && (
          <>
            {" "}
            (<bdi>{mot.precision}</bdi>)
          </>
        )}
      </div>
    </div>
  );
}
