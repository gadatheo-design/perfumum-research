/**
 * Lot S1 : les énoncés publics reliés à un article ou à un axe de recherche (enonces.parObjet).
 *
 * Sur la page d'un article : ceux qui s'appuient sur lui ; sans énoncé, la section ne s'affiche pas.
 * Sur la page d'un axe : thème par thème, puis ceux reliés à l'axe directement. Les fiches plante et
 * molécule les montrent dans « Liens et provenance ».
 */
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Loader2, ScrollText } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LigneEnonce } from "@/components/LigneEnonce";
import { ENONCES_PAR_PAGE, type LigneDEnonceDUnObjet } from "@shared/enonces";

/** Les lignes, par thème dans l'ordre reçu ; sans thème, « reliés à l'axe directement ». */
function parTheme(lignes: LigneDEnonceDUnObjet[]): Array<{ cle: string; titre: string; lignes: LigneDEnonceDUnObjet[] }> {
  const groupes = new Map<string, { cle: string; titre: string; lignes: LigneDEnonceDUnObjet[] }>();
  for (const l of lignes) {
    const cle = l.via ? `theme-${l.via.id}` : "axe";
    if (!groupes.has(cle)) groupes.set(cle, { cle, titre: l.via ? l.via.nom : "Reliés à l'axe directement", lignes: [] });
    groupes.get(cle)!.lignes.push(l);
  }
  return [...groupes.values()];
}

export function EnoncesDeLObjet({ type, id }: { type: "article" | "axe"; id: number }) {
  const utils = trpc.useUtils();
  const { data, isLoading, error } = trpc.enonces.parObjet.useQuery({ type, id }, { enabled: id > 0, retry: false, staleTime: 60_000 });
  const [suite, setSuite] = useState<LigneDEnonceDUnObjet[]>([]);
  const [prochain, setProchain] = useState<number | null>(null);
  const [enCours, setEnCours] = useState(false);
  useEffect(() => {
    setSuite([]);
    setProchain(data?.suivant ?? null);
  }, [data]);
  const charger = async () => {
    if (prochain === null) return;
    setEnCours(true);
    try {
      const r = await utils.enonces.parObjet.fetch({ type, id, decalage: prochain, limite: ENONCES_PAR_PAGE });
      setSuite(s => [...s, ...r.lignes]);
      setProchain(r.suivant);
    } finally {
      setEnCours(false);
    }
  };

  const surUnAxe = type === "axe";
  if (!surUnAxe && !data?.total) return null;
  const lignes = [...(data?.lignes ?? []), ...suite];
  return (
    <Card className={surUnAxe ? undefined : "mt-6"} data-section="enonces">
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
          <ScrollText className="h-5 w-5" aria-hidden="true" />
          {surUnAxe ? "Énoncés du projet" : "Énoncés qui s'appuient sur cet article"}
          {data && <span className="text-sm font-normal text-muted-foreground">({data.total})</span>}
        </CardTitle>
        <CardDescription>
          Les affirmations de recherche du projet, tirées des notes de Ted, chacune avec son statut.{" "}
          <Link href="/enonces" className="text-primary hover:underline">
            Tous les énoncés
          </Link>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {isLoading && <p className="text-sm text-muted-foreground">Chargement…</p>}
        {error && <p className="text-sm text-muted-foreground">Les énoncés ne peuvent pas être lus.</p>}
        {data?.total === 0 && <p className="text-sm text-muted-foreground">Aucun énoncé public n'est encore relié à cet axe, ni à l'un de ses thèmes.</p>}
        {surUnAxe ? (
          parTheme(lignes).map(g => (
            <section key={g.cle} className="space-y-2" data-groupe-enonces={g.cle}>
              <h3 className="text-sm md:text-sm font-semibold">{g.titre}</h3>
              <ul className="space-y-2">
                {g.lignes.map(l => (
                  <LigneEnonce key={l.id} enonce={l} />
                ))}
              </ul>
            </section>
          ))
        ) : (
          <ul className="space-y-2">
            {lignes.map(l => (
              <LigneEnonce key={l.id} enonce={l} />
            ))}
          </ul>
        )}
        {prochain !== null && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">
              {lignes.length} énoncés affichés sur {data?.total}
            </span>
            <Button variant="outline" size="sm" onClick={charger} disabled={enCours}>
              {enCours && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
              Afficher la suite
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default EnoncesDeLObjet;
