/**
 * Lot X1, parcours 3 : les mots du corpus qu'une graphie écrit, en tête des résultats de l'explorateur. Un mot
 * n'est pas une plante : chaque bouton nomme la fiche qu'il ouvre et sa nature, qui n'est pas toujours le
 * niveau de la chose désignée ; un geste, un objet ou une odeur n'en ouvre aucune.
 */
import { Link } from "wouter";
import { LienDuMot } from "@/components/MotDOrigine";
import { Button } from "@/components/ui/button";
import type { ChoseQuUnMotDesigne, FicheOuverteParUnMot, MotTrouve, MotsTrouves } from "@shared/lexique";

interface Actions {
  /** Ouvre la fiche du mot (`fiche` null), ou une fiche du site en passant par le mot. */
  ouvrir: (mot: MotTrouve, fiche: FicheOuverteParUnMot | null) => void;
  adresseDuMot: (cle: string) => string;
}

function Chose({ chose, ouvrir }: { chose: ChoseQuUnMotDesigne; ouvrir: (f: FicheOuverteParUnMot) => void }) {
  const { fiche, issueDe } = chose;
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1" data-chose={chose.nom}>
      <span>
        {chose.nom} <span className="text-xs text-muted-foreground">({chose.classe})</span>
      </span>
      {fiche ? (
        <Button type="button" size="sm" variant="outline" className="h-auto min-h-7 max-w-full whitespace-normal py-1 text-left text-xs" data-ouvrir-la-fiche={`${fiche.type}:${fiche.id}`} onClick={() => ouvrir(fiche)}>
          ouvrir {fiche.nom}, {fiche.nature}
        </Button>
      ) : (
        <span className="text-xs text-muted-foreground" data-sans-fiche>
          pas de fiche sur le site
        </span>
      )}
      {issueDe && (
        <span className="text-xs text-muted-foreground" data-issue-de={issueDe.id}>
          issue de la fiche {issueDe.nom} ({issueDe.nature}) :{" "}
          <button type="button" className="text-primary underline underline-offset-2" aria-label={`Ouvrir le dossier de ${issueDe.nom}, ${issueDe.nature}`} data-ouvrir-la-fiche={`${issueDe.type}:${issueDe.id}`} onClick={() => ouvrir(issueDe)}>
            ouvrir son dossier
          </button>
        </span>
      )}
    </li>
  );
}

export function LesMotsTrouves({ q, mots: { mots, autres }, ouvrir, adresseDuMot }: { q: string; mots: MotsTrouves } & Actions) {
  if (!mots.length && !autres) return null;
  return (
    <section className="space-y-2" data-mots-du-corpus={mots.length}>
      <h3 className="text-sm md:text-sm font-semibold">
        Mots <span className="font-normal text-muted-foreground">({mots.length} du corpus)</span>
      </h3>
      {mots.length > 0 && <p className="text-xs text-muted-foreground">Un mot n'est pas une plante : il peut en désigner une, plusieurs, ou aucune. Relevés dans des sources, non relus par un spécialiste.</p>}
      <ul className="divide-y text-sm">
        {mots.map(m => (
          <li key={m.cle} className="space-y-1 py-2 break-words" data-mot-trouve={m.cle}>
            <LienDuMot mot={m} href={adresseDuMot(m.cle)} surOuverture={() => ouvrir(m, null)}>
              <span className="block text-xs text-muted-foreground" data-raison-du-mot={m.raison}>
                trouvé par : {m.raison}
                {m.precision && <> (<bdi dir="ltr">{m.precision}</bdi>)</>}
              </span>
            </LienDuMot>
            {m.designe.length > 0 ? (
              <div>
                <p>Peut désigner :</p>
                <ul className="space-y-1 pl-3">
                  {m.designe.map(c => (
                    <Chose key={c.nom} chose={c} ouvrir={f => ouvrir(m, f)} />
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground" data-ne-designe-rien>
                Le corpus ne lui rattache aucune plante, aucune matière.
              </p>
            )}
            <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" data-fiche-du-mot={m.cle} onClick={() => ouvrir(m, null)}>
              la fiche du mot
            </Button>
          </li>
        ))}
      </ul>
      {autres > 0 && (
        <p className="text-xs text-muted-foreground" data-autres-mots={autres}>
          {autres} autre{autres > 1 ? "s" : ""} mot{autres > 1 ? "s" : ""}, par la même chose désignée, un lien ou une définition :{" "}
          <Link href={`/mots?q=${encodeURIComponent(q)}`} className="text-primary underline underline-offset-2">
            les voir parmi les mots
          </Link>
        </p>
      )}
    </section>
  );
}
