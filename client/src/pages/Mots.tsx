/**
 * Lot M1 : « Les mots de l'odeur » (/mots) : chercher un mot dans n'importe quelle écriture, la liste
 * par groupe ou par langue, et la grille de ce qu'un mot réunit (mots × facettes). La recherche tient
 * dans l'adresse (?q=). Les données viennent de lexique.* ; la page ne fait que lire.
 */
import { useEffect, useState } from "react";
import { Languages } from "lucide-react";
import { LicenceDuCorpus, LienDuMot } from "@/components/MotDOrigine";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDebounce } from "@/hooks/useDebounce";
import { isSourceUnavailableError } from "@/hooks/useServices";
import { trpc } from "@/lib/trpc";
import { RECHERCHE_MAX, direLaLecture, nomDeLaFacette, nomDuGroupe, type ListeDesMots, type MotDeLaListe } from "@shared/lexique";

const EXEMPLES = ["oud", "沈香", "香", "熏籠", "حرمل", "esfand", "vāsa"];
const memoire = { retry: false, staleTime: 5 * 60_000 } as const;

function Resultats({ q }: { q: string }) {
  const { data, error } = trpc.lexique.chercher.useQuery({ q }, { ...memoire, placeholderData: avant => avant });
  const total = data?.reduce((n, g) => n + g.resultats.length, 0) ?? 0;
  return (
    <section className="space-y-4" aria-label="Résultats" data-resultats={data ? total : undefined}>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {error ? "La recherche ne répond pas pour le moment." : !data ? "Recherche…" : total ? `${total} mot${total > 1 ? "s" : ""}` : "Rien dans ce corpus."}
      </p>
      {data?.map(g => (
        <div key={g.raison} data-raison={g.raison}>
          <h2 className="mt-0 mb-2 text-base md:text-base font-semibold first-letter:uppercase">
            {g.raison} <span className="font-normal text-muted-foreground">({g.resultats.length})</span>
          </h2>
          <ul className="space-y-1">
            {g.resultats.map(r => (
              <li key={r.mot.cle}>
                <LienDuMot mot={r.mot}>
                  {r.precision && (
                    <span className="text-sm">
                      {" "}
                      — <bdi>{r.precision}</bdi>
                    </span>
                  )}
                </LienDuMot>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p className="text-sm text-muted-foreground">Chaque résultat dit pourquoi il est là. La proximité de sens ou d'odeur n'est pas calculée.</p>
    </section>
  );
}

function ParPaquets({ mots, par }: { mots: MotDeLaListe[]; par: "groupe" | "langue" }) {
  const paquets = new Map<string, MotDeLaListe[]>();
  for (const m of mots) {
    const titre = par === "groupe" ? nomDuGroupe(m.groupe) : m.langue.nom;
    paquets.set(titre, [...(paquets.get(titre) ?? []), m]);
  }
  const titres = [...paquets.keys()];
  if (par === "langue") titres.sort((a, b) => a.localeCompare(b, "fr"));
  return (
    <div className="space-y-6">
      {titres.map(titre => (
        <section key={titre} data-paquet={titre}>
          <h2 className="mt-0 mb-2 text-lg md:text-lg font-semibold first-letter:uppercase">
            {titre} <span className="text-sm font-normal text-muted-foreground">({paquets.get(titre)!.length})</span>
          </h2>
          <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
            {paquets.get(titre)!.map(m => (
              <li key={m.cle} className="min-w-0 break-words">
                <LienDuMot mot={m} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Les sens d'une case de la grille, lus à la demande. */
function SensDeLaCase({ mot, facette }: { mot: MotDeLaListe; facette: string }) {
  const { data, error } = trpc.lexique.lire.useQuery({ cle: mot.cle }, memoire);
  return (
    <>
      <p>
        <LienDuMot mot={mot} /> · <strong>{nomDeLaFacette(facette)}</strong>
      </p>
      {!data && <p className="text-sm text-muted-foreground">{error ? "Ce mot ne peut pas être lu pour le moment." : "Chargement…"}</p>}
      <ul>
        {data?.sens
          .filter(s => s.facettes.includes(facette))
          .map((s, i) => {
            const source = data.sources.find(x => x.id === s.source);
            return (
              <li key={i}>
                {s.definition}{" "}
                {source && (
                  <span className="text-sm text-muted-foreground" dir="ltr">
                    {source.court}
                    {s.lieu && `, ${s.lieu}`} · {direLaLecture(source.lecture)}
                  </span>
                )}
              </li>
            );
          })}
      </ul>
    </>
  );
}

function Grille({ liste }: { liste: ListeDesMots }) {
  const [groupe, setGroupe] = useState(0);
  const [deuxAuMoins, setDeuxAuMoins] = useState(true);
  const [choisie, setChoisie] = useState<{ mot: MotDeLaListe; facette: string } | null>(null);
  const groupes = [...new Set(liste.mots.map(m => m.groupe))].sort((a, b) => a - b);
  const lignes = liste.mots.filter(m => (!groupe || m.groupe === groupe) && (!deuxAuMoins || m.facettes.length > 1)).sort((a, b) => b.facettes.length - a.facettes.length);
  const puce = (actif: boolean, texte: string, onClick: () => void) => (
    <Button key={texte} type="button" size="sm" variant={actif ? "default" : "outline"} aria-pressed={actif} onClick={onClick}>
      {texte}
    </Button>
  );
  return (
    <div className="space-y-4" data-grille>
      <p className="text-muted-foreground">
        Chaque case pleine est un sens donné par une source. Une ligne chargée est un mot qui réunit ce que d'autres langues séparent. Une case vide veut dire « pas trouvé dans les sources
        lues ». Le classement en facettes est proposé par PERFUMUM.
      </p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer la grille">
        {puce(!groupe, "Tous", () => setGroupe(0))}
        {groupes.map(g => puce(groupe === g, nomDuGroupe(g), () => setGroupe(g)))}
        {puce(deuxAuMoins, "Au moins deux facettes", () => setDeuxAuMoins(v => !v))}
      </div>
      <div className="min-h-20 rounded-md border p-3" aria-live="polite" data-sens-de-la-case>
        {choisie ? <SensDeLaCase key={`${choisie.mot.cle} ${choisie.facette}`} {...choisie} /> : <p className="text-sm text-muted-foreground">Choisir une case pour lire le sens et sa source.</p>}
      </div>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Grille des mots et des facettes">
        <table className="border-collapse text-sm">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 bg-background p-2 text-left">
                Mot
              </th>
              {liste.facettes.map(f => (
                <th key={f} scope="col" className="p-1 align-bottom font-normal">
                  <span className="inline-block rotate-180 [writing-mode:vertical-rl]">{nomDeLaFacette(f)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lignes.map(m => (
              <tr key={m.cle} data-ligne={m.cle}>
                <th scope="row" className="sticky left-0 z-10 w-36 min-w-36 bg-background p-2 text-left font-normal break-words sm:w-auto sm:min-w-64">
                  <LienDuMot mot={m} />
                </th>
                {liste.facettes.map(f => (
                  <td key={f} className="p-1 text-center">
                    {m.facettes.includes(f) ? (
                      <button
                        type="button"
                        className="h-7 w-7 rounded-sm bg-primary focus-visible:outline-2 focus-visible:outline-offset-2 aria-pressed:ring-2 aria-pressed:ring-ring aria-pressed:ring-offset-2"
                        aria-pressed={choisie?.mot.cle === m.cle && choisie.facette === f}
                        aria-label={`${m.translitteration ?? m.forme}, ${nomDeLaFacette(f)}`}
                        onClick={() => setChoisie({ mot: m, facette: f })}
                      />
                    ) : (
                      <span className="inline-block h-1 w-1 rounded-full bg-border" />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function Mots() {
  const [saisie, setSaisie] = useState(() => (new URLSearchParams(window.location.search).get("q") ?? "").slice(0, RECHERCHE_MAX));
  const q = useDebounce(saisie.trim(), 250);
  const [par, setPar] = useState<"groupe" | "langue">("groupe");
  const liste = trpc.lexique.liste.useQuery(undefined, memoire);
  useEffect(() => {
    const adresse = new URL(window.location.href);
    if ((adresse.searchParams.get("q") ?? "") === q) return;
    q ? adresse.searchParams.set("q", q) : adresse.searchParams.delete("q");
    window.history.replaceState(window.history.state, "", adresse);
  }, [q]);

  const n = liste.data?.nombres;
  return (
    <div className="container max-w-6xl space-y-6 py-8" data-page="mots">
      <header className="space-y-2">
        <h1 className="mt-0 mb-0 flex items-center gap-3 text-2xl md:text-3xl font-bold">
          <Languages className="h-7 w-7 shrink-0 text-primary" aria-hidden="true" />
          Les mots de l'odeur
        </h1>
        <p className="text-muted-foreground">
          Un mot n'est pas l'étiquette d'une chose odorante. Il coupe dans un enchaînement : une matière, un geste, une fumée, une odeur, une trace. Chaque mot garde sa forme d'origine, ses sens
          et leurs sources.
        </p>
        {n && liste.data && (
          <>
            <p className="text-sm" data-nombres>
              {n.mots} mots, {n.langues} langues, {n.ecritures} écritures, {n.sources} sources, consultées le {liste.data.consulteLe.split("-").reverse().join(".")}.
            </p>
            <p className="rounded-md border border-amber-600/50 bg-amber-500/10 px-3 py-2 text-sm" data-avertissement>
              {liste.data.avertissement}
            </p>
          </>
        )}
      </header>

      {liste.isLoading && <p className="text-muted-foreground">Chargement…</p>}
      {liste.error && (
        <p className="rounded-md border p-4" role="status" data-corpus-indisponible>
          {isSourceUnavailableError(liste.error) ? "Le corpus des mots est indisponible pour le moment. Le reste du site fonctionne." : "Les mots ne peuvent pas être lus pour le moment."}
        </p>
      )}

      {liste.data && (
        <>
          <div className="space-y-2" role="search">
            <Label htmlFor="mots-q">Chercher un mot, dans n'importe quelle écriture</Label>
            <Input id="mots-q" type="search" dir="auto" className="max-w-md" value={saisie} maxLength={RECHERCHE_MAX} autoComplete="off" spellCheck={false} onChange={e => setSaisie(e.target.value)} />
            <div className="flex flex-wrap gap-2" role="group" aria-label="Exemples">
              {EXEMPLES.map(x => (
                <Button key={x} type="button" size="sm" variant="outline" onClick={() => setSaisie(x)}>
                  <bdi>{x}</bdi>
                </Button>
              ))}
            </div>
          </div>
          {q && <Resultats q={q} />}

          <Tabs defaultValue="liste" className="space-y-4">
            <TabsList className="flex-wrap">
              <TabsTrigger value="liste">La liste</TabsTrigger>
              <TabsTrigger value="grille">Ce qu'un mot réunit</TabsTrigger>
            </TabsList>
            <TabsContent value="liste" className="space-y-4">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Ranger la liste">
                {(["groupe", "langue"] as const).map(p => (
                  <Button key={p} type="button" size="sm" variant={par === p ? "default" : "outline"} aria-pressed={par === p} onClick={() => setPar(p)}>
                    Par {p}
                  </Button>
                ))}
              </div>
              <ParPaquets mots={liste.data.mots} par={par} />
            </TabsContent>
            <TabsContent value="grille">
              <Grille liste={liste.data} />
            </TabsContent>
          </Tabs>

          <LicenceDuCorpus licence={liste.data.licence}>
            <p>
              <strong>Ce qu'elle couvre.</strong> {liste.data.licence.couvre}
            </p>
            <p>
              <strong>Ce qu'elle ne couvre pas.</strong> {liste.data.licence.neCouvrePas}
            </p>
            <p>
              <strong>Pour citer.</strong> {liste.data.licence.citer}
            </p>
          </LicenceDuCorpus>
        </>
      )}
    </div>
  );
}
