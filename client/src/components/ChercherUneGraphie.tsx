/**
 * Lot X1, parcours 2 : entrer dans l'explorateur par un nom, dans n'importe quelle écriture. La graphie est
 * cherchée sans ses espaces de bord (exploration.chercher) et vit dans l'adresse (?q=) ; si rien ne la porte, la
 * page le dit et ne propose rien d'autre. Ouvrir un résultat laisse deux étapes dans le fil : la recherche,
 * puis l'objet.
 *
 * Parcours 3 : les mots du corpus viennent d'abord, comptés à part. Ouvrir une fiche depuis un mot laisse trois
 * étapes : la recherche, le mot, la fiche. Ce qui ne porte la graphie que dans un mot plus long se replie.
 */
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { Loader2, Search } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BoutonDuFil } from "@/components/FilDEnquete";
import { LesMotsTrouves } from "@/components/LesMotsTrouves";
import { Graphie, JeuLocalPrive } from "@/components/LesNoms";
import { MaQuestion } from "@/components/MaQuestion";
import { changerLEnquete } from "@/lib/enquete";
import { empiler, suivre, type ObjetDeLEnquete } from "@shared/enquete";
import { adresseDUnMot, adresseDeLaRecherche, adresseDeLaSelection, estUnCentre, selectionParDefaut } from "@shared/exploration";
import { AUCUNE_FICHE, AUCUN_MOT_NI_FICHE, RECHERCHE_MAX, direLesEcritures, estCherchable, rogner, type GroupeDeResultats, type ResultatDeRecherche } from "@shared/formes";
import type { FicheOuverteParUnMot, MotCourt } from "@shared/lexique";

export function ChercherUneGraphie({ q, question }: { q: string | null; question: string | null }) {
  const [, naviguer] = useLocation();
  const [texte, setTexte] = useState(q ?? "");
  useEffect(() => setTexte(q ?? ""), [q]);
  const cherchable = q !== null && estCherchable(q);
  const { data, isLoading, error } = trpc.exploration.chercher.useQuery({ q: q ?? "" }, { enabled: cherchable, retry: false, staleTime: 5 * 60_000, refetchOnWindowFocus: false });

  const ici: ObjetDeLEnquete | null = q === null ? null : { type: "recherche", id: q, nom: q, adresse: adresseDeLaRecherche(q, question) };
  useEffect(() => {
    if (ici) changerLEnquete(e => suivre(e, ici, []));
  }, [ici?.adresse]); // eslint-disable-line react-hooks/exhaustive-deps

  const changerLaQuestion = (nouvelle: string | null) => naviguer(q === null ? `/explorer${nouvelle ? `?question=${encodeURIComponent(nouvelle)}` : ""}` : adresseDeLaRecherche(q, nouvelle), { replace: true });
  const chercher = (e: React.FormEvent) => {
    e.preventDefault();
    const graphie = rogner(texte);
    setTexte(graphie);
    if (estCherchable(graphie) && graphie !== q) naviguer(adresseDeLaRecherche(graphie, question));
  };
  /** Ouvre le dernier objet du chemin ; chacun est une étape du fil, après la recherche. */
  function suivreLeChemin(...chemin: ObjetDeLEnquete[]) {
    if (!ici) return;
    const heure = new Date().toISOString();
    const etapes = [ici, ...chemin].map(o => ({ ...o, heure, sigles: [] }));
    changerLEnquete(e => etapes.slice(1).reduce((x, etape, i) => empiler(x, etapes[i], etape), e));
    naviguer(chemin[chemin.length - 1].adresse);
  }
  /**
   * Une plante s'ouvre sur son dossier ; une préparation, sur sa page. Un autre centre, sur la liste : c'est elle
   * qui montre ses noms, par lesquels on arrive (lot X2d : pour une molécule, elle s'écrit « rendu=liste »).
   */
  const etapeVers = (r: Pick<ResultatDeRecherche, "type" | "id" | "nom" | "adresse">): ObjetDeLEnquete | null => {
    const adresse = estUnCentre(r.type) ? adresseDeLaSelection({ ...selectionParDefaut({ type: r.type, id: r.id }), rendu: r.type === "plante" ? "dossier" : "liste", question }, true) : r.adresse;
    return adresse ? { type: r.type, id: r.id, nom: r.nom, adresse } : null;
  };
  function ouvrir(r: ResultatDeRecherche) {
    const but = etapeVers(r);
    if (but) suivreLeChemin(but);
  }
  function ouvrirParUnMot(mot: MotCourt, fiche: FicheOuverteParUnMot | null) {
    const leMot: ObjetDeLEnquete = { type: "mot", id: mot.cle, nom: mot.forme, adresse: adresseDUnMot(mot.cle, question) };
    const but = fiche && etapeVers(fiche);
    suivreLeChemin(leMot, ...(but ? [but] : []));
  }
  const nombreDeMots = data?.mots?.mots.length ?? 0;
  const longs = data?.dansUnMotPlusLong ?? { total: 0, groupes: [] };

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
          Un nom, dans son écriture (casse et accents ne comptent pas pour les lettres latines)
        </label>
        <div className="flex flex-wrap gap-2">
          <Input id="graphie" dir="auto" className="h-10 flex-1 min-w-48 max-w-2xl" value={texte} autoComplete="off" spellCheck={false} onChange={e => setTexte(e.target.value)} data-graphie-cherchee />
          <Button type="submit" className="h-10" disabled={!estCherchable(texte)}>
            <Search className="h-4 w-4 mr-1" aria-hidden="true" /> Chercher
          </Button>
        </div>
        {[...rogner(texte)].length > RECHERCHE_MAX && <p className="text-xs text-destructive">{RECHERCHE_MAX} caractères au plus.</p>}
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
            {data.total === 0 && nombreDeMots === 0 && longs.total === 0 ? (
              <span data-aucune-fiche>{data.mots ? AUCUN_MOT_NI_FICHE : AUCUNE_FICHE}</span>
            ) : (
              // Trois comptes, jamais additionnés.
              <span data-total-des-resultats>
                {[
                  data.mots && `${nombreDeMots} mot${nombreDeMots > 1 ? "s" : ""} du corpus`,
                  `${data.total} résultat${data.total > 1 ? "s" : ""} dans la base`,
                  longs.total > 0 && `${longs.total} de plus dans un mot plus long`,
                ]
                  .filter(Boolean)
                  .join(" ; ")}
              </span>
            )}
          </p>
          {data.mots && <LesMotsTrouves q={data.q} mots={data.mots} ouvrir={ouvrirParUnMot} adresseDuMot={cle => adresseDUnMot(cle, question)} />}
          {data.groupes.map(g => (
            <Groupe key={g.cle} g={g} ouvrir={ouvrir} />
          ))}
          {longs.total > 0 && (
            // Repliée ; ouverte d'emblée quand rien d'autre ne répond.
            <details key={data.q} open={data.total === 0 && nombreDeMots === 0} className="text-sm" data-dans-un-mot-plus-long={longs.total}>
              <summary className="cursor-pointer">dans un mot plus long ({longs.total})</summary>
              <div className="mt-3 space-y-5">
                {longs.groupes.map(g => (
                  <Groupe key={g.cle} g={g} ouvrir={ouvrir} />
                ))}
              </div>
            </details>
          )}
          {[...data.groupes, ...longs.groupes].some(g => g.total > g.resultats.length) && <p className="text-xs text-muted-foreground">Vingt résultats au plus par groupe : ceux que leur nom porte d'abord, puis l'ordre alphabétique.</p>}
          <JeuLocalPrive formes={data.jeuLocal} />
        </div>
      )}
    </section>
  );
}

function Groupe({ g, ouvrir }: { g: GroupeDeResultats; ouvrir: (r: ResultatDeRecherche) => void }) {
  return (
    <section className="space-y-1" data-groupe-de-resultats={g.cle} data-total={g.total}>
      <h3 className="text-sm md:text-sm font-semibold">
        {g.libelle}{" "}
        <span className="font-normal text-muted-foreground">
          ({g.total}
          {g.resultats.length < g.total && `, les ${g.resultats.length} premiers`})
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
  );
}
