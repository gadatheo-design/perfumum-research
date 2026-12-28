/**
 * Lot X1 : entrer dans l'explorateur par un nom. La graphie est cherchée telle quelle, dans toute écriture,
 * à la validation ; elle vit dans l'adresse (/explorer?graphie=…) et reste à l'écran telle qu'écrite. Une
 * graphie que rien ne porte est une réponse : la page ne propose aucune fiche à sa place.
 */
import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { Loader2, Search } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormesPrivees, Graphie, adresseDeLaGraphie } from "@/components/FormesRelevees";
import { adresseDeLaSelection, estUnCentre, selectionParDefaut } from "@shared/exploration";
import { libelleDUnObjet } from "@shared/objets";

export function ChercherUneGraphie({ graphie }: { graphie: string | null }) {
  const [, naviguer] = useLocation();
  const [saisie, setSaisie] = useState(graphie ?? "");
  useEffect(() => setSaisie(graphie ?? ""), [graphie]);
  const q = graphie?.trim() ?? "";
  const lue = trpc.exploration.chercher.useQuery({ q }, { enabled: q.length > 0 && q.length <= 80, retry: false, staleTime: 5 * 60_000, refetchOnWindowFocus: false });
  const valider = (e: FormEvent) => {
    e.preventDefault();
    if (saisie.trim()) naviguer(adresseDeLaGraphie(saisie.trim()));
  };
  const r = lue.data;
  return (
    <section className="space-y-4 my-6" aria-label="Chercher une graphie" data-chercher-une-graphie>
      <form onSubmit={valider} className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm grow max-w-md">
          Une graphie, un nom
          <Input type="search" dir="auto" maxLength={80} value={saisie} onChange={e => setSaisie(e.target.value)} />
        </label>
        <Button type="submit" disabled={!saisie.trim()}>
          <Search className="h-4 w-4 mr-1" aria-hidden="true" /> Chercher
        </Button>
      </form>
      <p className="text-xs text-muted-foreground">Cherchée telle quelle, sans traduction ni synonyme ajouté. La casse et les accents ne comptent pas en écriture latine.</p>
      {q.length > 80 && <p role="alert">Une graphie a quatre-vingts caractères au plus.</p>}
      {lue.isLoading && q && (
        <p className="text-sm text-muted-foreground flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Recherche…
        </p>
      )}
      {lue.error && <p>La recherche ne peut pas être faite pour l'instant.</p>}
      {r && (
        <div className="space-y-5" data-resultats-de-graphie={r.total}>
          <p role="status">
            <Graphie texte={r.graphie} /> <span className="text-sm text-muted-foreground">(écriture {r.ecriture}, détectée)</span> : {r.total ? `${r.total} résultat${r.total > 1 ? "s" : ""} dans la base` : "aucune fiche ne porte cette graphie"}.
          </p>
          {r.groupes.filter(g => g.total > 0).map(g => (
            <section key={g.type} className="space-y-1" data-groupe-de-resultats={g.type}>
              <h2 className="text-lg md:text-lg font-semibold">
                {libelleDUnObjet(g.type, 2)} <span className="text-sm font-normal text-muted-foreground">({g.total}{g.total > g.resultats.length && `, les ${g.resultats.length} premiers`})</span>
              </h2>
              <ul className="divide-y text-sm">
                {g.resultats.map(x => {
                  const adresse = estUnCentre(x.type) && typeof x.id === "number" ? adresseDeLaSelection(selectionParDefaut({ type: x.type, id: x.id }), true) : x.adresse;
                  return (
                    <li key={String(x.id)} className="py-1.5" data-resultat={`${x.type}:${x.id}`}>
                      {adresse ? (
                        <Link href={adresse} className="text-primary hover:underline">
                          <bdi dir="auto">{x.nom}</bdi>
                        </Link>
                      ) : (
                        <bdi dir="auto">{x.nom}</bdi>
                      )}{" "}
                      <span className="text-xs text-muted-foreground">
                        {x.type === "plante" ? `${libelleDUnObjet("plante", 1, x.nature)}${x.nature && x.nature !== "matière" ? `, ${x.nature}` : ""}` : libelleDUnObjet(x.type)} · {x.id}
                      </span>
                      <ul className="text-xs text-muted-foreground">
                        {x.trouvees.map((t, i) => (
                          <li key={i}>
                            {t.colonne} : <bdi dir="auto">{t.graphie}</bdi>
                          </li>
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {r.essaiPrive && <FormesPrivees formes={r.essaiPrive.formes} total={r.essaiPrive.total} />}
        </div>
      )}
    </section>
  );
}
