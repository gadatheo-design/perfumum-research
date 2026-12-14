/**
 * Administration — Rapprochements proposés : retrouver le DOI d'une fiche par son titre
 * (lot L2, suite 2).
 *
 * Pour chaque fiche créée par l'import, masquée et sans DOI : une recherche OpenAlex sur le titre
 * nettoyé, année ± 1, 5 résultats au plus. Chaque résultat est une proposition « Candidate »
 * (donnée calculée) ; la page dit, avant de lancer, combien de recherches et quel coût. Accepter
 * donne le DOI à la fiche, sans toucher au titre de Ted ; la fiche reste masquée jusqu'à
 * « Publier les fiches dont le DOI est vérifié ».
 *
 * Un DOI déjà porté par une autre fiche (souvent une fiche « l3-… » créée par LOTUS, lot L3) : la
 * page le dit (« Déjà en base : fiche n° X ») et propose « Relier à la fiche existante » au lieu
 * d'accepter. L'Entrée de Ted et ses liens passent à cette fiche, qui n'est pas réécrite ; la fiche
 * de l'import reste masquée, avec une note.
 */
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";
import type { inferRouterOutputs } from "@trpc/server";
import { ExternalLink, Loader2, Search, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import type { AppRouter } from "../../../../../server/routers";
import { BadgeVisibilite, Filtre } from "./commun";

type Fiche = inferRouterOutputs<AppRouter>["sourcesTed"]["rapprochements"]["doiParTitre"]["liste"]["fiches"][number];
type Candidat = Fiche["candidats"][number];

const TAILLE = 50;
const ETATS = [
  { valeur: "a_decider", libelle: "à décider" },
  { valeur: "acceptee", libelle: "DOI accepté" },
  { valeur: "sans_resultat", libelle: "aucun résultat" },
];
const STATUT_COULEUR: Record<string, string> = {
  Candidate: "bg-slate-100 text-slate-800 border-slate-300",
  Acceptée: "bg-emerald-100 text-emerald-900 border-emerald-300",
  Rejetée: "bg-rose-100 text-rose-900 border-rose-300",
};

const dollars = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 4 })} $`;

function LigneCandidat({ c, accepteAilleurs }: { c: Candidat; accepteAilleurs: boolean }) {
  const utils = trpc.useUtils();
  const decider = trpc.sourcesTed.rapprochements.doiParTitre.decider.useMutation({
    onSuccess: () => {
      utils.sourcesTed.rapprochements.doiParTitre.invalidate();
      utils.sourcesTed.entrees.invalidate();
    },
  });
  const relier = trpc.sourcesTed.rapprochements.doiParTitre.relier.useMutation({
    onSuccess: () => {
      utils.sourcesTed.rapprochements.doiParTitre.invalidate();
      utils.sourcesTed.entrees.invalidate();
    },
  });
  const [justification, setJustification] = useState("");
  if (c.aucunResultat) {
    return <li className="p-3 text-sm text-muted-foreground">Recherche faite : {c.indice ?? "aucun résultat"}.</li>;
  }
  const reunie = c.statut === "Acceptée" && (c.justification ?? "").startsWith("Relié à la fiche existante");
  const envoyer = (decision: "Acceptée" | "Rejetée") => decider.mutate({ id: c.id, decision, justification: justification.trim() });
  return (
    <li className="space-y-2 p-3 text-sm" data-candidat-doi={c.id}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge
          variant="outline"
          className={c.classe === "probable" ? "border-emerald-400 bg-emerald-50 text-emerald-900" : "border-amber-400 bg-amber-50 text-amber-900"}
        >
          {c.classe}
        </Badge>
        <Badge variant="outline" className={STATUT_COULEUR[c.statut] ?? ""}>
          {c.statut}
        </Badge>
        <Badge variant="secondary" title="Proposé par une méthode automatique : recherche OpenAlex sur le titre">
          calculé · openalex-titre
        </Badge>
        {c.doi && (
          <a
            href={`https://doi.org/${c.doi}`}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1 font-mono text-xs text-primary hover:underline break-all"
          >
            {c.doi}
            <ExternalLink className="h-3 w-3 shrink-0" />
          </a>
        )}
      </div>
      <p className="break-words">{c.libelle}</p>
      {c.indice && <p className="text-xs text-muted-foreground">Indice : {c.indice}</p>}
      {c.porteur && !reunie && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900" data-doublon-doi={c.porteur.id}>
          Déjà en base : fiche n° {c.porteur.id} (
          <Link href={`/admin/sources/entrees/${c.porteur.id}`} className="font-mono underline break-all">
            {c.porteur.entryKey}
          </Link>
          ), « {c.porteur.titre} », créée par {c.porteur.origine}.{" "}
          {c.porteur.relieeA
            ? `Elle est déjà reliée à l'Entrée ${c.porteur.relieeA} : deux Entrées pour une fiche, à régler à la main.`
            : "Plutôt qu'accepter : la relier. L'Entrée de Ted et ses liens passent à cette fiche, qui n'est pas réécrite ; la fiche de l'import reste masquée."}
        </p>
      )}
      {c.justification && <p className="text-xs">Décision : {c.justification}</p>}
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[14rem] flex-1 space-y-1">
          <Label htmlFor={`jd-${c.id}`} className="text-xs">
            Justification
          </Label>
          <Input id={`jd-${c.id}`} value={justification} maxLength={5000} onChange={e => setJustification(e.target.value)} />
        </div>
        {c.statut !== "Acceptée" && !accepteAilleurs && !c.porteur && (
          <Button size="sm" disabled={!justification.trim() || decider.isPending} onClick={() => envoyer("Acceptée")}>
            Accepter ce DOI
          </Button>
        )}
        {c.statut !== "Acceptée" && !accepteAilleurs && c.porteur && !c.porteur.relieeA && (
          <Button
            size="sm"
            disabled={!justification.trim() || relier.isPending}
            onClick={() => relier.mutate({ id: c.id, justification: justification.trim() })}
          >
            Relier à la fiche existante n° {c.porteur.id}
          </Button>
        )}
        {c.statut !== "Rejetée" && !reunie && (
          <Button size="sm" variant="outline" disabled={!justification.trim() || decider.isPending} onClick={() => envoyer("Rejetée")}>
            Rejeter
          </Button>
        )}
      </div>
      {decider.error && <p className="text-destructive">{decider.error.message}</p>}
      {relier.error && <p className="text-destructive">{relier.error.message}</p>}
    </li>
  );
}

function CarteFiche({ f }: { f: Fiche }) {
  const accepte = f.candidats.find(c => c.statut === "Acceptée");
  return (
    <li className="space-y-2 p-3" data-fiche-doi={f.id}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <BadgeVisibilite masquee={f.masquee} />
        <Badge variant="secondary" title="Titre importé du paquet de Ted (Notion)">
          importé · Notion (Ted)
        </Badge>
        {f.clePaquet && <span className="font-mono text-xs text-muted-foreground">{f.clePaquet}</span>}
        <Link href={`/admin/sources/entrees/${f.id}`} className="font-mono text-xs text-primary hover:underline break-all">
          {f.entryKey}
        </Link>
      </div>
      <p className="font-medium break-words">{f.titre}</p>
      <p className="text-xs text-muted-foreground">
        {f.annee ?? "année inconnue"} · {f.auteurs || "auteurs inconnus"}
      </p>
      {accepte && f.reunie && (
        <p className="rounded-md border border-emerald-300 bg-emerald-50 p-2 text-xs text-emerald-900">
          Réunie avec la fiche n° {accepte.porteur?.id ?? "?"}, qui porte le DOI {accepte.doi} : l'Entrée de Ted et ses liens y sont
          passés. Cette fiche-ci reste masquée.
        </p>
      )}
      {accepte && !f.reunie && (
        <p className="rounded-md border border-emerald-300 bg-emerald-50 p-2 text-xs text-emerald-900">
          DOI accepté : {f.doi ?? accepte.doi}. Le titre de Ted reste ; celui d'OpenAlex est gardé à part.{" "}
          {f.masquee && (
            <>
              La fiche reste masquée : la publier par{" "}
              <Link href="/admin/sources/fiches" className="underline">
                « Publier les fiches dont le DOI est vérifié »
              </Link>
              .
            </>
          )}
        </p>
      )}
      <ul className="divide-y rounded-md border">
        {f.candidats.map(c => (
          <LigneCandidat key={c.id} c={c} accepteAilleurs={!!accepte && accepte.id !== c.id} />
        ))}
      </ul>
    </li>
  );
}

type Bilan = { cherchees: number; avecResultats: number; sansResultat: number; nouvelles: number; probables: number; cout: number; arret: string; restantes: number | null };
const BILAN_VIDE: Bilan = { cherchees: 0, avecResultats: 0, sansResultat: 0, nouvelles: 0, probables: 0, cout: 0, arret: "", restantes: null };

export function DoiParTitre() {
  const utils = trpc.useUtils();
  const estimation = trpc.sourcesTed.rapprochements.doiParTitre.estimation.useQuery();
  const chercher = trpc.sourcesTed.rapprochements.doiParTitre.chercher.useMutation();
  const [etat, setEtat] = useState("a_decider");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [enCours, setEnCours] = useState(false);
  const [bilan, setBilan] = useState<Bilan | null>(null);
  const arreter = useRef(false);
  const liste = trpc.sourcesTed.rapprochements.doiParTitre.liste.useQuery({
    etat: (etat || undefined) as "a_decider" | "acceptee" | "sans_resultat" | undefined,
    q: q.trim() || undefined,
    limite: TAILLE,
    decalage: page * TAILLE,
  });
  useEffect(() => setPage(0), [etat, q]);

  // La recherche se fait par appels courts, relancés tant qu'il reste des fiches et que rien ne l'arrête.
  const lancer = async () => {
    arreter.current = false;
    setEnCours(true);
    let b: Bilan = { ...BILAN_VIDE };
    setBilan(b);
    try {
      for (;;) {
        const r = await chercher.mutateAsync({});
        b = {
          cherchees: b.cherchees + r.cherchees,
          avecResultats: b.avecResultats + r.avecResultats,
          sansResultat: b.sansResultat + r.sansResultat,
          nouvelles: b.nouvelles + r.nouvelles,
          probables: b.probables + r.probables,
          cout: Math.round((b.cout + r.coutOpenAlexUsd) * 1e6) / 1e6,
          arret: r.arret,
          restantes: r.restantes,
        };
        setBilan(b);
        if (r.arret || r.restantes === 0 || r.cherchees === 0 || arreter.current) break;
      }
    } catch (error) {
      setBilan({ ...b, arret: error instanceof Error ? error.message : "La recherche a échoué." });
    } finally {
      setEnCours(false);
      utils.sourcesTed.rapprochements.invalidate();
    }
  };

  const e = estimation.data;
  const total = liste.data?.total ?? 0;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">DOI par le titre</CardTitle>
        <CardDescription>
          Pour chaque fiche créée par l'import, masquée et sans DOI : une recherche OpenAlex sur son titre (sans la parenthèse
          « (Auteur, année) » ni les mentions entre crochets), année ± 1, cinq résultats au plus. « Probable » : titre concordant
          et année à ± 1 ; le reste est « à relire ». Rien n'est écrit sur la fiche tant qu'on n'accepte pas ; une fiche déjà
          cherchée ne l'est plus.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {estimation.error && <p className="text-sm text-destructive">{estimation.error.message}</p>}
        {e && (
          <div className="space-y-1 text-sm" data-estimation-doi>
            <p>
              {e.fichesSansDoi} fiche(s) masquée(s) sans DOI, dont {e.dejaCherchees} déjà cherchée(s).{" "}
              <strong>
                {e.aChercher} recherche(s) à faire, environ {dollars(e.coutEstimeUsd)}
              </strong>{" "}
              ({dollars(e.coutParRechercheUsd)} l'une, d'après la documentation d'OpenAlex).
            </p>
            <p className="text-muted-foreground">
              {e.budget
                ? `Budget OpenAlex du jour : ${dollars(e.budget.restantUsd)} restants${e.budget.limiteUsd != null ? ` sur ${dollars(e.budget.limiteUsd)}` : ""}.`
                : "Budget OpenAlex du jour : inconnu tant qu'aucun appel n'a été fait."}{" "}
              La recherche s'arrête sous {dollars(e.seuilBasUsd)}, le seuil gardé aux pages publiques.
            </p>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={lancer} disabled={enCours || !e || e.aChercher === 0}>
            {enCours ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
            Lancer la recherche{e && e.aChercher > 0 ? ` (${e.aChercher})` : ""}
          </Button>
          {enCours && (
            <Button variant="outline" onClick={() => (arreter.current = true)}>
              <Square className="mr-2 h-4 w-4" />
              Arrêter après ce lot
            </Button>
          )}
        </div>
        {bilan && (
          <div className="space-y-1 text-sm">
            <p>
              {bilan.cherchees} fiche(s) cherchée(s) : {bilan.avecResultats} avec des résultats, {bilan.sansResultat} sans ;{" "}
              {bilan.nouvelles} proposition(s) nouvelle(s), dont {bilan.probables} « probable(s) ». Coût : {dollars(bilan.cout)}.
              {bilan.restantes != null && ` Restent ${bilan.restantes} fiche(s) à chercher.`}
            </p>
            {bilan.arret && <p className="rounded-md border border-amber-300 bg-amber-50 p-2 text-amber-900">{bilan.arret}</p>}
          </div>
        )}

        <div className="flex flex-wrap items-end gap-3">
          <Filtre id="f-doi-etat" titre="Fiches" valeur={etat} onChange={setEtat} options={[]} tous="Toutes" extra={ETATS} />
          <div className="min-w-[12rem] flex-1 space-y-1">
            <Label htmlFor="f-doi-q">Chercher</Label>
            <Input id="f-doi-q" value={q} onChange={ev => setQ(ev.target.value)} placeholder="titre, clé de la fiche, clé du paquet" />
          </div>
        </div>
        <p className="text-sm text-muted-foreground">{liste.isLoading ? "…" : `${total} fiche${total > 1 ? "s" : ""}`}</p>
        <ul className="divide-y rounded-md border">
          {liste.data?.fiches.map(f => (
            <CarteFiche key={f.id} f={f} />
          ))}
          {liste.data && liste.data.fiches.length === 0 && <li className="p-3 text-sm text-muted-foreground">Aucune fiche.</li>}
        </ul>
        {total > TAILLE && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(p => p - 1)}>
              Précédentes
            </Button>
            <span>
              {page * TAILLE + 1}–{Math.min(total, (page + 1) * TAILLE)} sur {total}
            </span>
            <Button variant="outline" size="sm" disabled={(page + 1) * TAILLE >= total} onClick={() => setPage(p => p + 1)}>
              Suivantes
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
