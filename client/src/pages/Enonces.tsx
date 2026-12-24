/**
 * Lot S1 : « Énoncés du projet » (/enonces), la liste publique des énoncés de Ted.
 *
 * Tous les énoncés publics (enonces.liste), par pages de 50, du plus récemment vérifié au plus
 * ancien ; filtres par échelle, statut, type de relation, axe et thème, et une recherche. Chaque
 * ligne mène à la fiche de l'énoncé (/enonces/:id). L'en-tête, le pied de page et le fil d'Ariane
 * sont ceux du site, une fois (WithLayout). La page ne fait que lire.
 */
import { useDeferredValue, useEffect, useState } from "react";
import { ScrollText } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LigneEnonce } from "@/components/LigneEnonce";
import { EMPTY_SELECT_VALUE, fromSelectValue, toSelectValue } from "@/lib/selectEmptyValue";
import { ECHELLE_AUCUNE, ENONCES_PAR_PAGE, type CompteDeValeur } from "@shared/enonces";

function Choix({
  id,
  titre,
  valeur,
  onChange,
  options,
  tous = "Tous",
}: {
  id: string;
  titre: string;
  valeur: string;
  onChange: (v: string) => void;
  options: Array<{ valeur: string; libelle: string }>;
  tous?: string;
}) {
  return (
    <div className="space-y-1 min-w-[10rem] max-w-full">
      <Label htmlFor={id}>{titre}</Label>
      <Select value={toSelectValue(valeur)} onValueChange={v => onChange(fromSelectValue(v))}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={EMPTY_SELECT_VALUE}>{tous}</SelectItem>
          {options.map(o => (
            <SelectItem key={o.valeur} value={o.valeur}>
              {o.libelle}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

const avecCompte = (comptes: CompteDeValeur[] | undefined) =>
  (comptes ?? []).filter((c): c is { valeur: string; n: number } => c.valeur !== null).map(c => ({ valeur: c.valeur, libelle: `${c.valeur} (${c.n})` }));

export default function Enonces() {
  const [echelle, setEchelle] = useState("");
  const [statut, setStatut] = useState("");
  const [typeRelation, setTypeRelation] = useState("");
  /** « axe:<id> » ou « theme:<id> ». */
  const [rangement, setRangement] = useState("");
  const [q, setQ] = useState("");
  const recherche = useDeferredValue(q.trim());
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [echelle, statut, typeRelation, rangement, recherche]);

  const [sorte, idRange] = rangement.split(":");
  const liste = trpc.enonces.liste.useQuery(
    {
      echelle: echelle || undefined,
      statut: statut || undefined,
      typeRelation: typeRelation || undefined,
      axeId: sorte === "axe" ? Number(idRange) : undefined,
      themeId: sorte === "theme" ? Number(idRange) : undefined,
      q: recherche || undefined,
      limite: ENONCES_PAR_PAGE,
      decalage: page * ENONCES_PAR_PAGE,
    },
    { placeholderData: avant => avant, staleTime: 60_000, retry: false }
  );
  const filtres = liste.data?.filtres;
  const sansEchelle = filtres?.echelles.find(e => e.valeur === null)?.n ?? 0;
  const total = liste.data?.total ?? 0;
  const filtre = Boolean(echelle || statut || typeRelation || rangement || recherche);

  return (
    <div className="container py-8 max-w-5xl space-y-6" data-page="enonces">
      <header className="space-y-2">
        <h1 className="flex items-center gap-3 text-2xl md:text-3xl font-bold">
          <ScrollText className="h-7 w-7 text-primary shrink-0" aria-hidden="true" />
          Énoncés du projet
        </h1>
        <p className="text-muted-foreground">
          Les énoncés sont les affirmations de recherche du projet, tirées des notes de Ted. Chacun porte son statut : canonique, candidat ou à
          vérifier. Un énoncé relié à une fiche l'est par un pont accepté ; ses appuis sont des notices de la bibliographie.
        </p>
      </header>

      <div className="flex flex-wrap items-end gap-3" role="group" aria-label="Filtrer les énoncés">
        <Choix
          id="enonces-echelle"
          titre="Échelle"
          valeur={echelle}
          onChange={setEchelle}
          tous="Toutes"
          options={[...avecCompte(filtres?.echelles), ...(sansEchelle ? [{ valeur: ECHELLE_AUCUNE, libelle: `non renseignée (${sansEchelle})` }] : [])]}
        />
        <Choix id="enonces-statut" titre="Statut" valeur={statut} onChange={setStatut} options={avecCompte(filtres?.statuts)} />
        <Choix id="enonces-type" titre="Type de relation" valeur={typeRelation} onChange={setTypeRelation} options={avecCompte(filtres?.typesRelation)} />
        <Choix
          id="enonces-axe"
          titre="Axe ou thème"
          valeur={rangement}
          onChange={setRangement}
          options={(filtres?.axes ?? []).flatMap(a => [
            { valeur: `axe:${a.id}`, libelle: `${a.code} · ${a.nom}` },
            ...a.themes.map(t => ({ valeur: `theme:${t.id}`, libelle: `${a.code} › ${t.nom}` })),
          ])}
        />
        <div className="space-y-1 min-w-[12rem] flex-1">
          <Label htmlFor="enonces-q">Chercher</Label>
          <Input id="enonces-q" type="search" value={q} maxLength={200} onChange={e => setQ(e.target.value)} placeholder="affirmation, sujet, objet, clé" />
        </div>
      </div>

      <p className="text-sm text-muted-foreground" aria-live="polite" data-total-enonces={liste.data ? total : undefined}>
        {liste.isLoading ? "Chargement…" : `${total} énoncé${total > 1 ? "s" : ""}`}
      </p>
      {liste.error && <p className="text-sm text-muted-foreground">Les énoncés ne peuvent pas être lus pour le moment.</p>}
      {liste.data && total === 0 && (
        <p className="text-sm text-muted-foreground">{filtre ? "Aucun énoncé ne correspond à ces filtres." : "Aucun énoncé n'est encore public."}</p>
      )}
      <ul className="space-y-3">
        {liste.data?.lignes.map(e => (
          <LigneEnonce key={e.id} enonce={e} />
        ))}
      </ul>
      {total > ENONCES_PAR_PAGE && (
        <nav className="flex flex-wrap items-center gap-2 text-sm" aria-label="Pages de la liste">
          <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(p => p - 1)}>
            Précédents
          </Button>
          <span>
            {page * ENONCES_PAR_PAGE + 1}–{Math.min(total, (page + 1) * ENONCES_PAR_PAGE)} sur {total}
          </span>
          <Button variant="outline" size="sm" disabled={(page + 1) * ENONCES_PAR_PAGE >= total} onClick={() => setPage(p => p + 1)}>
            Suivants
          </Button>
        </nav>
      )}
    </div>
  );
}
