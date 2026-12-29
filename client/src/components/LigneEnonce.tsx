/**
 * Lot S1 : un énoncé public dans une liste (/enonces, page d'un article, page d'un axe).
 *
 * La clé courte, le statut et la nature du lien, l'affirmation (elle mène à la fiche, /enonces/:id), puis ce à quoi il
 * est relié : les fiches de ses ponts acceptés, ses axes et ses thèmes, le nombre de ses notices.
 */
import { Link } from "wouter";
import { Badge } from "@/components/ui/badge";
import { BadgeStatutEnonce } from "@/components/StatutEnonce";
import type { LigneDEnonce } from "@shared/enonces";

export function LigneEnonce({ enonce: e }: { enonce: LigneDEnonce }) {
  const mention = [e.niveauPreuve && `preuve : ${e.niveauPreuve.toLowerCase()}`, e.confiance && `confiance : ${e.confiance.toLowerCase()}`].filter(Boolean).join(" · ");
  return (
    <li className="rounded-md border p-3 space-y-2" data-enonce-public={e.id}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="font-mono">{e.cleCourte}</span>
        <BadgeStatutEnonce statut={e.statut} />
        {e.natureDuLien && (
          <Badge variant="outline" title="Nature du lien" data-nature-du-lien>
            {e.natureDuLien}
          </Badge>
        )}
        <span>{e.echelle ?? "échelle non renseignée"}</span>
        {mention && <span>{mention}</span>}
      </div>
      <Link href={`/enonces/${e.id}`} className="block text-sm leading-snug text-primary hover:underline break-words">
        {e.assertion}
      </Link>
      {(e.portee || e.referenceVerifiee) && (
        <dl className="space-y-1 text-xs">
          {(
            [
              ["Portée", e.portee],
              ["Référence vérifiée", e.referenceVerifiee],
            ] as const
          ).map(
            ([libelle, valeur]) =>
              valeur && (
                <div key={libelle}>
                  <dt className="inline text-muted-foreground">{libelle} : </dt>
                  <dd className="inline break-words">{valeur}</dd>
                </div>
              )
          )}
        </dl>
      )}
      {(e.cibles.length > 0 || e.axes.length > 0 || e.themes.length > 0 || e.notices > 0) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {e.cibles.map((c, i) => (
            <span key={`${c.type}:${c.id ?? i}`}>
              <span className="text-muted-foreground">{c.type} : </span>
              {c.adresse ? (
                <Link href={c.adresse} className="hover:underline">
                  {c.nom}
                </Link>
              ) : (
                c.nom
              )}
            </span>
          ))}
          {e.axes.map(a => (
            <Link key={a.id} href={a.adresse}>
              <Badge variant="outline" className="cursor-pointer hover:bg-accent" title={a.nom}>
                {a.code}
              </Badge>
            </Link>
          ))}
          {e.themes.map(t => (
            <Badge key={t.id} variant="secondary">
              {t.nom}
            </Badge>
          ))}
          {e.notices > 0 && (
            <span className="text-muted-foreground">
              {e.notices} notice{e.notices > 1 ? "s" : ""}
            </span>
          )}
        </div>
      )}
    </li>
  );
}

export default LigneEnonce;
