/**
 * Lot N4b : le sigle de provenance d'un lien (V, N, L, B, H, P, D), avec sa légende au survol.
 * Un lien P (proposé) ou D (déduit) se distingue d'un lien établi : bordure en tirets, jamais de
 * couleur pleine, « non établi » dans sa légende (shared/provenance.ts, `presenterSigle`).
 */
import { Badge } from "@/components/ui/badge";
import { LEGENDE_DE_PROVENANCE, PROVENANCES, presenterSigle } from "@shared/provenance";

export function SigleProvenance({ provenance, avecStatut = false }: { provenance: string | null | undefined; avecStatut?: boolean }) {
  // Un lien P ou D n'est jamais présenté comme établi : tirets, et « non établi » dans le titre.
  const s = presenterSigle(provenance);
  return (
    <Badge
      variant="outline"
      title={s.titre}
      aria-label={`Provenance ${s.titre}`}
      data-provenance={s.sigle}
      data-etabli={s.etabli ? "oui" : "non"}
      className={`text-xs font-mono shrink-0 ${s.etabli ? "" : "border-dashed text-muted-foreground"}`}
    >
      {s.sigle}
      {avecStatut ? <span className="font-sans ml-1">{s.statut}</span> : null}
    </Badge>
  );
}

/** La légende des sigles, sobre : une ligne par sigle montré (tous, par défaut). */
export function LegendeProvenance({ sigles }: { sigles?: readonly string[] }) {
  const montres = PROVENANCES.filter(p => !sigles || sigles.includes(p));
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 text-xs text-muted-foreground">
      {montres.map(p => (
        <div key={p} className="contents">
          <dt className="font-mono font-semibold">{p}</dt>
          <dd>{LEGENDE_DE_PROVENANCE[p]}</dd>
        </div>
      ))}
    </dl>
  );
}
