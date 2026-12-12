/**
 * Administration — Fiches créées par l'import des sources de Ted (lot L2, suite).
 *
 * Décision de Ted (11.12) : une fiche de la bibliographie créée par l'import
 * reste masquée — hors de toute réponse publique — jusqu'à ce qu'il la publie.
 * Une fiche qui existait déjà, seulement reliée, n'est jamais masquée et
 * n'apparaît pas ici.
 *
 * - la liste : masquées ou publiées, DOI vérifié dans le paquet ou non ;
 *   publier ou masquer une fiche (la ligne est archivée d'abord) ;
 * - « Publier les fiches dont le DOI est vérifié », en deux temps : l'aperçu
 *   lit les DOI auprès d'OpenAlex et n'écrit rien ; « Appliquer » relit et
 *   ne publie que les concordantes.
 */
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";
import { BookOpen, CheckCircle2, Loader2, SearchCheck } from "lucide-react";
import { useState } from "react";
import { Link } from "wouter";
import { BadgeVisibilite, Filtre, TAILLE_PAGE } from "./sources/commun";

type Visibilite = "" | "masquees" | "publiees";
type Doi = "" | "verifie" | "non_verifie";

const VERDICT_COULEUR: Record<string, string> = {
  concordant: "border-emerald-400 text-emerald-800",
  "DOI d'un autre article": "border-rose-400 text-rose-800",
  introuvable: "border-amber-400 text-amber-900",
};

function PublicationParDoi({ apresPublication }: { apresPublication: () => void }) {
  const apercu = trpc.sourcesTed.entrees.apercuPublicationParDoi.useMutation();
  const appliquer = trpc.sourcesTed.entrees.appliquerPublicationParDoi.useMutation({ onSuccess: apresPublication });
  const a = apercu.data;
  const concordantes = a?.lignes.filter(l => l.verdict === "concordant") ?? [];
  const r = appliquer.data;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Publier les fiches dont le DOI est vérifié</CardTitle>
        <CardDescription>
          En deux temps, comme l'import. L'aperçu lit le DOI de chaque fiche masquée auprès d'OpenAlex, par lots de 100, et le classe
          comme le contrôle des DOI du pilote : concordant (même titre), DOI d'un autre article, introuvable. Il n'écrit rien.
          « Appliquer » relit les DOI et ne publie que les fiches concordantes. Verdict calculé, pas validé.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => { appliquer.reset(); apercu.mutate({}); }} disabled={apercu.isPending || appliquer.isPending}>
            {apercu.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <SearchCheck className="mr-2 h-4 w-4" />}
            Lire les DOI (aperçu)
          </Button>
          {a && concordantes.length > 0 && !r && (
            <Button
              variant="default"
              onClick={() => appliquer.mutate({ ids: concordantes.map(l => l.id) })}
              disabled={appliquer.isPending}
            >
              {appliquer.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
              Appliquer : publier {concordantes.length} fiche{concordantes.length > 1 ? "s" : ""} concordante{concordantes.length > 1 ? "s" : ""}
            </Button>
          )}
        </div>
        {apercu.error && <p className="text-sm text-destructive">{apercu.error.message}</p>}
        {appliquer.error && <p className="text-sm text-destructive">{appliquer.error.message}</p>}
        {r && (
          <p className="text-sm font-medium text-emerald-800">
            {r.publiees.length} fiche{r.publiees.length > 1 ? "s" : ""} publiée{r.publiees.length > 1 ? "s" : ""}.
            {r.note ? ` ${r.note}` : ""}
          </p>
        )}
        {a && (
          <div className="space-y-2">
            <p className="text-sm">
              {a.comptes.fiches} fiche{a.comptes.fiches > 1 ? "s" : ""} masquée{a.comptes.fiches > 1 ? "s" : ""} avec un DOI :{" "}
              {a.comptes.concordant} concordante{a.comptes.concordant > 1 ? "s" : ""}, {a.comptes.autre_article} DOI d'un autre article,{" "}
              {a.comptes.introuvable} introuvable{a.comptes.introuvable > 1 ? "s" : ""}
              {a.comptes.illisible ? `, ${a.comptes.illisible} DOI illisible${a.comptes.illisible > 1 ? "s" : ""}` : ""}
              {a.comptes.non_lu ? `, ${a.comptes.non_lu} non lu${a.comptes.non_lu > 1 ? "s" : ""}` : ""}. {a.appelsOpenAlex} appel
              {a.appelsOpenAlex > 1 ? "s" : ""} à OpenAlex.
            </p>
            {a.note && <p className="text-sm text-amber-800">{a.note}</p>}
            {a.lignes.length > 0 && (
              <div className="max-h-[28rem] overflow-auto rounded border">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-muted text-left">
                    <tr>
                      <th className="p-2">Verdict</th>
                      <th className="p-2">Fiche</th>
                      <th className="p-2">OpenAlex</th>
                    </tr>
                  </thead>
                  <tbody>
                    {a.lignes.map(l => (
                      <tr key={l.id} className="border-t align-top">
                        <td className="p-2">
                          <Badge variant="outline" className={VERDICT_COULEUR[l.verdict] ?? ""}>
                            {l.verdict}
                          </Badge>
                        </td>
                        <td className="p-2">
                          <Link href={`/admin/sources/entrees/${l.id}`} className="text-primary hover:underline">
                            {l.titre}
                          </Link>
                          <div className="font-mono text-xs text-muted-foreground break-all">
                            {l.doi}
                            {l.annee != null ? ` · ${l.annee}` : ""}
                          </div>
                        </td>
                        <td className="p-2">
                          {l.titreOpenAlex || <span className="text-muted-foreground">—</span>}
                          {l.anneeOpenAlex != null && (
                            <span className={l.ecartAnnee ? "text-amber-800" : "text-muted-foreground"}> · {l.anneeOpenAlex}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function SourcesFiches() {
  const [visibilite, setVisibilite] = useState<Visibilite>("masquees");
  const [doi, setDoi] = useState<Doi>("");
  const [q, setQ] = useState("");
  const [decalage, setDecalage] = useState(0);
  const utils = trpc.useUtils();
  const liste = trpc.sourcesTed.entrees.listeImportees.useQuery({
    visibilite: visibilite || undefined,
    doi: doi || undefined,
    q: q || undefined,
    limite: TAILLE_PAGE,
    decalage,
  });
  const rafraichir = () => utils.sourcesTed.entrees.invalidate();
  const publier = trpc.sourcesTed.entrees.publier.useMutation({ onSuccess: rafraichir });
  const l = liste.data;

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="container max-w-6xl space-y-6">
        <Breadcrumbs
          customItems={[
            { label: "Administration", path: "/admin" },
            { label: "Import des sources de Ted", path: "/admin/sources/import" },
            { label: "Fiches créées par l'import" },
          ]}
        />
        <div className="flex items-center gap-3">
          <BookOpen className="h-8 w-8 text-primary" />
          <h1 className="text-3xl font-bold">Fiches créées par l'import des sources de Ted</h1>
        </div>
        <p className="text-muted-foreground">
          Une fiche créée par l'import reste masquée — absente de toute page publique, des comptes, de la frise, des exports — jusqu'à
          ce qu'elle soit publiée. Chaque publication archive d'abord la ligne et note la date et l'auteur. Les fiches qui existaient
          déjà sur le site, seulement reliées au paquet, ne sont jamais masquées et ne figurent pas ici.
        </p>

        <PublicationParDoi apresPublication={rafraichir} />

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              Les fiches {l ? `(${l.total}${visibilite ? "" : `, dont ${l.masquees} masquée${l.masquees > 1 ? "s" : ""}`})` : ""}
            </CardTitle>
            <CardDescription>
              « DOI vérifié » : OpenAlex a reconnu le DOI quand le paquet a été préparé (titre OpenAlex rempli dans le paquet).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
              <Filtre
                id="visibilite"
                titre="Visibilité"
                valeur={visibilite}
                onChange={v => { setVisibilite(v as Visibilite); setDecalage(0); }}
                options={[]}
                tous="Toutes"
                extra={[{ valeur: "masquees", libelle: "masquées" }, { valeur: "publiees", libelle: "publiées" }]}
              />
              <Filtre
                id="doi"
                titre="DOI"
                valeur={doi}
                onChange={v => { setDoi(v as Doi); setDecalage(0); }}
                options={[]}
                tous="Tous"
                extra={[{ valeur: "verifie", libelle: "vérifié" }, { valeur: "non_verifie", libelle: "non vérifié ou absent" }]}
              />
              <div className="space-y-1 min-w-[14rem] flex-1">
                <Label htmlFor="q">Titre, clé ou DOI</Label>
                <Input id="q" value={q} onChange={e => { setQ(e.target.value); setDecalage(0); }} placeholder="Rechercher" />
              </div>
            </div>
            {publier.error && <p className="text-sm text-destructive">{publier.error.message}</p>}
            {liste.isLoading ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : liste.error ? (
              <p className="text-sm text-destructive">{liste.error.message}</p>
            ) : !l || l.lignes.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune fiche.</p>
            ) : (
              <ul className="divide-y text-sm">
                {l.lignes.map(f => (
                  <li key={f.id} className="flex flex-wrap items-start justify-between gap-3 py-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <BadgeVisibilite masquee={f.masquee} />
                        {f.doiVerifie && <Badge variant="secondary">DOI vérifié</Badge>}
                        <Link href={`/admin/sources/entrees/${f.id}`} className="text-primary hover:underline">
                          {f.titre}
                        </Link>
                      </div>
                      <div className="text-xs text-muted-foreground break-all">
                        {[f.clePaquet, f.auteurs, f.annee, f.doi].filter(v => v != null && v !== "").join(" · ")}
                        {f.publieeLe ? ` · ${f.masquee ? "masquée" : "publiée"} le ${new Date(f.publieeLe).toLocaleDateString("fr-FR")}` : ""}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant={f.masquee ? "default" : "outline"}
                      disabled={publier.isPending}
                      onClick={() => publier.mutate({ id: f.id, publique: f.masquee })}
                    >
                      {f.masquee ? "Publier la fiche" : "Masquer la fiche"}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {l && l.total > TAILLE_PAGE && (
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" disabled={decalage === 0} onClick={() => setDecalage(Math.max(0, decalage - TAILLE_PAGE))}>
                  Précédentes
                </Button>
                <span className="text-sm text-muted-foreground">
                  {decalage + 1}–{Math.min(decalage + TAILLE_PAGE, l.total)} sur {l.total}
                </span>
                <Button variant="outline" size="sm" disabled={decalage + TAILLE_PAGE >= l.total} onClick={() => setDecalage(decalage + TAILLE_PAGE)}>
                  Suivantes
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
