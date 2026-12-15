/**
 * Les deux grands réseaux plantes–molécules (/graphe-plante-molecule, /reseau-plantes-molecules) :
 * une vue bornée, demandée au serveur (plantMoleculeLinks.reseau, finitions L3 du 15.12).
 *
 * Après LOTUS, tous les couples pèseraient environ 20 Mo. La page charge les plantes les plus
 * reliées d'abord, quarante couples au plus par plante ; « Charger plus » ajoute des plantes,
 * les filtres resserrent la vue. Les comptes et les classements viennent du serveur, sur tous
 * les couples qui passent les filtres.
 */
import { useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EMPTY_SELECT_VALUE, fromSelectValue, toSelectValue } from "@/lib/selectEmptyValue";
import { Loader2, Plus } from "lucide-react";

export const PAS_DU_RESEAU = 25;
export const RESEAU_MAX = 100;

export function useReseauPlantesMolecules() {
  const [limit, setLimit] = useState(PAS_DU_RESEAU);
  const [familleBotanique, setFamilleBotanique] = useState("");
  const [familleMoleculaire, setFamilleMoleculaire] = useState("");
  const query = trpc.plantMoleculeLinks.reseau.useQuery(
    { limit, familleBotanique: familleBotanique || null, familleMoleculaire: familleMoleculaire || null },
    { placeholderData: keepPreviousData }
  );
  return {
    ...query,
    limit,
    chargerPlus: () => setLimit(l => Math.min(RESEAU_MAX, l + PAS_DU_RESEAU)),
    familleBotanique,
    familleMoleculaire,
    choisirFamilleBotanique: (f: string) => {
      setFamilleBotanique(f);
      setLimit(PAS_DU_RESEAU);
    },
    choisirFamilleMoleculaire: (f: string) => {
      setFamilleMoleculaire(f);
      setLimit(PAS_DU_RESEAU);
    },
  };
}

export type ReseauPlantesMolecules = ReturnType<typeof useReseauPlantesMolecules>;

export function ReseauPlantesMoleculesControles({ reseau }: { reseau: ReseauPlantesMolecules }) {
  const d = reseau.data;
  const peutCharger = !!d && d.vue.plantesRestantes > 0 && reseau.limit < RESEAU_MAX;
  return (
    <div className="space-y-3" data-reseau="controles">
      <div className="flex flex-wrap items-center gap-2">
        <Select value={toSelectValue(reseau.familleBotanique)} onValueChange={v => reseau.choisirFamilleBotanique(fromSelectValue(v))}>
          <SelectTrigger className="w-full sm:w-60" aria-label="Famille botanique">
            <SelectValue placeholder="Toutes les familles botaniques" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={EMPTY_SELECT_VALUE}>Toutes les familles botaniques</SelectItem>
            {(d?.filtres.famillesBotaniques ?? []).map(f => (
              <SelectItem key={f} value={f}>
                {f}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={toSelectValue(reseau.familleMoleculaire)} onValueChange={v => reseau.choisirFamilleMoleculaire(fromSelectValue(v))}>
          <SelectTrigger className="w-full sm:w-60" aria-label="Famille de molécules">
            <SelectValue placeholder="Toutes les familles de molécules" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={EMPTY_SELECT_VALUE}>Toutes les familles de molécules</SelectItem>
            {(d?.filtres.famillesMoleculaires ?? []).map(f => (
              <SelectItem key={f} value={f}>
                {f}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {peutCharger && (
          <Button variant="outline" size="sm" onClick={reseau.chargerPlus} disabled={reseau.isFetching}>
            {reseau.isFetching ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : <Plus className="h-4 w-4 mr-2" aria-hidden />}
            Charger plus ({Math.min(PAS_DU_RESEAU, d!.vue.plantesRestantes)} plantes)
          </Button>
        )}
      </div>
      {d && (
        <p className="text-sm text-muted-foreground" data-reseau="vue">
          Vue : les {d.vue.plantes.length} plantes les plus reliées sur {d.resume.plantes}, {d.vue.couplesMontres} couples montrés sur{" "}
          {d.resume.totalCouples} ({d.vue.couplesParPlante} au plus par plante : signatures et rôles majeurs d'abord).
          {reseau.limit >= RESEAU_MAX && d.vue.plantesRestantes > 0 && " Pour voir d'autres plantes, choisir une famille."}
        </p>
      )}
    </div>
  );
}
