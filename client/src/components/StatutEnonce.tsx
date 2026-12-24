/** Le statut d'un énoncé, en badge : pages publiques (lot S1) et administration (lot L2). */
import { Badge } from "@/components/ui/badge";

export const STATUT_ENONCE_COULEUR: Record<string, string> = {
  Candidate: "bg-slate-100 text-slate-800 border-slate-300",
  Canonique: "bg-emerald-100 text-emerald-900 border-emerald-300",
  "À vérifier": "bg-amber-100 text-amber-900 border-amber-300",
  Rejetée: "bg-rose-100 text-rose-900 border-rose-300",
};

export function BadgeStatutEnonce({ statut }: { statut: string }) {
  return (
    <Badge variant="outline" className={STATUT_ENONCE_COULEUR[statut] ?? ""}>
      {statut}
    </Badge>
  );
}
