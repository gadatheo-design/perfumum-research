/**
 * Lot X2d : « Voir ses relations », dans l'en-tête d'une fiche plante ou molécule. Un vrai lien vers le
 * cadre « Explorer les relations » : il s'active au clavier, se copie, et l'adresse garde le « # ».
 *
 * Au clic, c'est le cadre qui place la page (client/src/lib/arriveeSurLaFiche.ts), d'un coup : le site fait
 * défiler en douceur vers une ancre, et le dessin doit venir en haut de l'écran au même endroit qu'à
 * l'arrivée par « Mettre au centre ». Un clic avec une touche (nouvel onglet) reste celui du navigateur.
 * Le lien ne paraît pas quand le cadre n'est pas dans la page.
 */
import { Waypoints } from "lucide-react";
import { ANCRE_DES_RELATIONS, useCadreDesRelations, venirAuxRelations } from "@/lib/versLesRelations";

export function LienVersLesRelations({ type, id, className }: { type: "plante" | "molécule"; id: number; className: string }) {
  const cle = `${type}:${id}`;
  const present = useCadreDesRelations(cle);
  if (!present) return null;
  return (
    <a
      href={`#${ANCRE_DES_RELATIONS}`}
      className={className}
      data-voir-ses-relations={cle}
      onClick={e => {
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (venirAuxRelations(cle)) e.preventDefault();
      }}
    >
      <Waypoints className="h-3 w-3 shrink-0" aria-hidden="true" />
      Voir ses relations
    </a>
  );
}
