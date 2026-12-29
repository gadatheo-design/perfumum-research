/**
 * Lot X1, parcours 2 : entrer dans l'explorateur par un nom, dans n'importe quelle écriture. La graphie est
 * cherchée telle quelle (exploration.chercher) et vit dans l'adresse (?q=) ; si rien ne la porte, la page
 * le dit et ne propose rien d'autre. Ouvrir un résultat laisse deux étapes dans le fil : la recherche,
 * puis l'objet.
 */
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Loader2, Search } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AutresVocabulairesDUnMot } from "@/components/AutresVocabulaires";
import { BoutonDuFil } from "@/components/FilDEnquete";
import { Graphie, JeuLocalPrive } from "@/components/LesNoms";
import { MaQuestion } from "@/components/MaQuestion";
import { changerLEnquete } from "@/lib/enquete";
import { empiler, suivre, type ObjetDeLEnquete } from "@shared/enquete";
import { adresseDeLaRecherche, adresseDeLaSelection, estUnCentre, selectionParDefaut } from "@shared/exploration";
import { ecrireChemin, lireChemin } from "@shared/vocabulaires";
import { AUCUNE_FICHE, RECHERCHE_MAX, direLesEcritures, estCherchable, type ResultatDeRecherche } from "@shared/formes";

export function ChercherUneGraphie({ q, question }: { q: string | null; question: string | null }) {
  const [, naviguer] = useLocation();
  const [texte, setTexte] = useState(q ?? "");
  useEffect(() => setTexte(q ?? ""), [q]);
  const cherchable = q !== null && estCherchable(q);
  const { data, isLoading, error } = trpc.exploration.chercher.useQuery({ q: q ?? "" }, { enabled: cherchable, retry: false, staleTime: 5 * 60_000, refetchOnWindowFocus: false });

  // Essai SKOS : le chemin suivi dans les vocabulaires externes vit dans l'adresse, comme la graphie.
  const chemin = lireChemin(new URLSearchParams(window.location.search).get("voc"));
  const avecChemin = (adresse: string, voc: readonly string[]) => (voc.length ? `${adresse}&voc=${ecrireChemin(voc)}` : adresse);
  const ici: ObjetDeLEnquete | null = q === null ? null : { type: "recherche", id: q, nom: q, adresse: avecChemin(adresseDeLaRecherche(q, question), chemin) };
  useEffect(() => {
    if (ici) changerLEnquete(e => suivre(e, ici, []));
  }, [ici?.adresse]); // eslint-disable-line react-hooks/exhaustive-deps

  const changerLaQuestion = (nouvelle: string | null) => naviguer(q === null ? `/explorer${nouvelle ? `?question=${encodeURIComponent(nouvelle)}` : ""}` : avecChemin(adresseDeLaRecherche(q, nouvelle), chemin), { replace: true });
  const chercher = (e: React.FormEvent) => {
    e.preventDefault();
    if (estCherchable(texte) && texte !== q) naviguer(adresseDeLaRecherche(texte, question));
  };
  function ouvrir(r: ResultatDeRecherche) {
    // Une plante s'ouvre sur son dossier ; une préparation, sur sa page.
    const adresse = estUnCentre(r.type) ? adresseDeLaSelection({ ...selectionParDefaut({ type: r.type, id: r.id }), rendu: r.type === "plante" ? "dossier" : "liste", question }, true) : r.adresse;
    if (!adresse || !ici) return;
    const heure = new Date().toISOString();
    changerLEnquete(e => empiler(e, { ...ici, heure, sigles: [] }, { type: r.type, id: r.id, nom: r.nom, adresse, heure, sigles: [] }));
    naviguer(adresse);
  }
  /** Une molécule atteinte par un vocabulaire externe : la recherche, puis la fiche, dans le fil. */
  function ouvrirUneMolecule(o: { id: number; nom: string }, voc: string[]) {
    if (!ici) return;
    const heure = new Date().toISOString();
    const adresse = adresseDeLaSelection({ ...selectionParDefaut({ type: "molécule", id: o.id }), question, voc }, true);
    changerLEnquete(e => empiler(e, { ...ici, heure, sigles: [] }, { type: "molécule", id: o.id, nom: o.nom, adresse, heure, sigles: [] }));
    naviguer(adresse);
  }

  return (
    <section className="rounded-lg border bg-card p-4 md:p-6 my-6 space-y-4" aria-labelledby="chercher-titre" data-chercher-une-graphie>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="chercher-titre" className="text-lg font-semibold">
          Entrer par un nom
        </h2>
        <BoutonDuFil />
      </div>
      <form onSubmit={chercher} className="space-y-1">
        <label htmlFor="graphie" className="block text-xs text-muted-foreground">
          Un nom, dans son écriture : il est cherché tel quel (casse et accents ne comptent pas pour les lettres latines)
        </label>
        <div className="flex flex-wrap gap-2">
          <Input id="graphie" dir="auto" className="h-10 flex-1 min-w-48 max-w-2xl" value={texte} autoComplete="off" spellCheck={false} onChange={e => setTexte(e.target.value)} data-graphie-cherchee />
          <Button type="submit" className="h-10" disabled={!estCherchable(texte)}>
            <Search className="h-4 w-4 mr-1" aria-hidden="true" /> Chercher
          </Button>
        </div>
        {[...texte].length > RECHERCHE_MAX && <p className="text-xs text-destructive">{RECHERCHE_MAX} caractères au plus.</p>}
      </form>
      <MaQuestion question={question} changer={changerLaQuestion} />

      {q !== null && !cherchable && <p className="text-sm text-muted-foreground">Cette graphie dépasse {RECHERCHE_MAX} caractères : elle ne peut pas être cherchée.</p>}
      {isLoading && cherchable && (
        <p className="text-sm text-muted-foreground flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Lecture…
        </p>
      )}
      {error && <p className="text-sm text-muted-foreground">La recherche ne peut pas répondre pour l'instant.</p>}
      {data && cherchable && (
        <div className="space-y-5" data-resultats={data.total}>
          <p className="text-sm" role="status">
            <Graphie className="font-semibold">{data.q}</Graphie> <span className="text-xs text-muted-foreground">(écriture détectée : {direLesEcritures(data.ecritures)})</span> :{" "}
            {data.total === 0 ? (
              // Une lecture plafonnée sans résultat n'est pas une absence : elle ne le dit pas.
              data.auMoins ? <span>rien dans les premières lignes lues, et il en reste : précisez la graphie.</span> : <span data-aucune-fiche>{AUCUNE_FICHE}</span>
            ) : (
              <span data-total-des-resultats>
                {data.auMoins && "au moins "}
                {data.total} résultat{data.total > 1 ? "s" : ""}
              </span>
            )}
          </p>
          {data.groupes.map(g => (
            <section key={g.cle} className="space-y-1" data-groupe-de-resultats={g.cle}>
              <h3 className="text-sm md:text-sm font-semibold">
                {g.libelle}{" "}
                <span className="font-normal text-muted-foreground">
                  ({g.plafonne && "au moins "}
                  {g.total})
                </span>
              </h3>
              <ul className="divide-y text-sm">
                {g.resultats.map(r => (
                  <li key={r.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-1.5" data-resultat={`${r.type}:${r.id}`}>
                    <div className="min-w-0 flex-1 basis-60">
                      <p>
                        <Graphie className="font-medium">{r.nom}</Graphie>{" "}
                        <span className="text-xs text-muted-foreground">
                          {r.nature} {r.id}
                        </span>
                      </p>
                      <ul className="text-xs text-muted-foreground">
                        {r.trouvees.map((t, i) => (
                          <li key={i} data-trouvee={t.colonne}>
                            {t.libelle} : <Graphie className="text-foreground">{t.graphie}</Graphie> <span>· langue : {t.langue}</span>
                          </li>
                        ))}
                        {r.autres > 0 && <li>et {r.autres} autre{r.autres > 1 ? "s" : ""} de ses formes</li>}
                      </ul>
                    </div>
                    <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" aria-label={`Ouvrir ${r.nom}`} data-ouvrir={`${r.type}:${r.id}`} onClick={() => ouvrir(r)}>
                      ouvrir
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {data.auMoins && <p className="text-xs text-muted-foreground">Vingt résultats au plus par groupe : ceux que leur nom porte d'abord, puis l'ordre alphabétique.</p>}
          <JeuLocalPrive formes={data.jeuLocal} />
        </div>
      )}
      {q !== null && cherchable && <AutresVocabulairesDUnMot q={q} chemin={chemin} changer={voc => naviguer(avecChemin(adresseDeLaRecherche(q, question), voc))} ouvrir={ouvrirUneMolecule} />}
    </section>
  );
}
