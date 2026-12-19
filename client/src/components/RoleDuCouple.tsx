/**
 * Le rôle d'un couple plante–molécule, et l'intertitre des couples « fumée » (lot N3d, C8).
 * Un couple « fumée » dit ce qu'une source a trouvé dans la fumée de la plante, pas dans la
 * plante : il s'affiche à part, sous son propre libellé. Libellés : `shared/roleDuCouple.ts`.
 */
import { Wind } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { EXPLICATION_FUMEE, LIBELLE_FUMEE, estDansLaFumee, libelleDuRole } from "@shared/roleDuCouple";

export function RoleDuCouple({ role, className }: { role: string | null | undefined; className?: string }) {
  const libelle = libelleDuRole(role);
  if (!libelle) return null;
  if (estDansLaFumee(role)) {
    return (
      <Badge variant="outline" className={cn("text-xs gap-1 border-slate-400/50 bg-slate-500/10 text-slate-600 dark:text-slate-300", className)}>
        <Wind className="h-3 w-3" aria-hidden="true" />
        {libelle}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className={cn("text-xs", className)}>
      {libelle}
    </Badge>
  );
}

/** Se place avant le premier couple « fumée » d'une liste (dans une grille, il prend toute la rangée). */
export function IntertitreFumee({ className }: { className?: string }) {
  return (
    <div className={cn("col-span-full pt-3 mt-1 border-t", className)} role="heading" aria-level={4}>
      <p className="text-sm font-medium flex items-center gap-2">
        <Wind className="h-4 w-4 text-slate-500" aria-hidden="true" />
        {LIBELLE_FUMEE}
      </p>
      <p className="text-xs text-muted-foreground">{EXPLICATION_FUMEE}</p>
    </div>
  );
}
