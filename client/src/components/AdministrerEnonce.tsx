/**
 * Lot S1 : publier ou masquer un énoncé, le relier et le délier (administration).
 *
 * Monté dans /admin/sources/enonces et dans la carte de l'énoncé, pour un administrateur seulement.
 * Chaque écriture archive d'abord la ligne (server/sources/publicationEnonces.ts, liensEnonces.ts).
 * Un article dont le DOI n'est dans aucune notice se crée ici depuis OpenAlex, puis se relie.
 */
import { useDeferredValue, useState } from "react";
import { Eye, EyeOff, Link2, Link2Off, Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { estMasqueALaMain, estPublieParLaRegle } from "@shared/enonces";

const TYPES = [
  { type: "Taxon", libelle: "une plante", aide: "nom, nom latin ou identifiant" },
  { type: "Molécule", libelle: "une molécule", aide: "nom, numéro CAS ou identifiant" },
  { type: "Article", libelle: "un article", aide: "titre, DOI ou identifiant" },
  { type: "Axe", libelle: "un axe de recherche", aide: "code ou nom" },
  { type: "Thème", libelle: "un thème", aide: "nom du thème ou de son axe" },
  { type: "Lieu-période", libelle: "un lieu-période", aide: "nom" },
] as const;
type TypeARelier = (typeof TYPES)[number]["type"];

/** L'état public d'un énoncé, en badge : public, en attente (la règle le publierait), masqué par quelqu'un, ou rejeté. */
export function BadgePublicationEnonce({ publique, publiePar, statut }: { publique: boolean; publiePar: number | null; statut: string }) {
  if (publique)
    return (
      <Badge variant="outline" className="border-emerald-400 text-emerald-800" data-publication="public">
        <Eye className="mr-1 h-3 w-3" aria-hidden="true" />
        public
      </Badge>
    );
  if (estPublieParLaRegle({ publique, publiePar, statut }))
    return (
      <Badge variant="outline" data-publication="en_attente">
        <EyeOff className="mr-1 h-3 w-3" aria-hidden="true" />
        en attente
      </Badge>
    );
  return (
    <Badge variant="outline" className="border-amber-400 bg-amber-50 text-amber-900" data-publication="masque">
      <EyeOff className="mr-1 h-3 w-3" aria-hidden="true" />
      {estMasqueALaMain({ publique, publiePar }) ? "masqué par décision" : "masqué (rejeté)"}
    </Badge>
  );
}

export function AdministrerEnonce({ id }: { id: number }) {
  const admin = useAuth().user?.role === "admin";
  const utils = trpc.useUtils();
  const { data: carte } = trpc.sourcesTed.enonces.carte.useQuery({ id }, { enabled: admin, retry: false, staleTime: 60_000 });
  // Un lien ou une publication change aussi les lectures publiques : les énoncés, « Liens et provenance ».
  const onSuccess = () => Promise.all([utils.sourcesTed.invalidate(), utils.enonces.invalidate(), utils.relations.invalidate()]);
  const publier = trpc.sourcesTed.enonces.publier.useMutation({ onSuccess });
  const relier = trpc.sourcesTed.enonces.relier.useMutation({ onSuccess });
  const delier = trpc.sourcesTed.enonces.delier.useMutation({ onSuccess });
  const creer = trpc.sourcesTed.enonces.creerNotice.useMutation({ onSuccess: () => utils.sourcesTed.enonces.chercherCibles.invalidate() });

  const [type, setType] = useState<TypeARelier>("Taxon");
  const [champ, setChamp] = useState<"sujet" | "objet">("sujet");
  const [q, setQ] = useState("");
  const [justification, setJustification] = useState("");
  const recherche = useDeferredValue(q.trim());
  const cibles = trpc.sourcesTed.enonces.chercherCibles.useQuery({ type, q: recherche }, { enabled: admin, retry: false, staleTime: 30_000 });
  if (!admin || !carte) return null;

  const publique = Boolean(carte.enonce.publique);
  const publiePar = (carte.enonce.publiePar ?? null) as number | null;
  const surUnChamp = type === "Taxon" || type === "Molécule";
  const occupe = publier.isPending || relier.isPending || delier.isPending || creer.isPending;
  const erreur = publier.error ?? relier.error ?? delier.error ?? creer.error;
  const oublierLesErreurs = () => [publier, relier, delier, creer].forEach(m => m.reset());
  const liens = [
    ...carte.ponts
      .filter(p => p.statut === "Acceptée" && p.cibleType !== "Article")
      .map(p => ({ cle: `pont-${p.id}`, detail: `${p.champ} · ${p.cibleType}`, nom: p.cibleLibelle ?? `${p.cibleType} ${p.cibleId}`, cible: { rapprochementId: p.id } })),
    ...carte.articles.map(a => ({ cle: `article-${a.id}`, detail: "appui · Article", nom: a.titre || `Article ${a.id}`, cible: { articleId: a.id } })),
  ];

  return (
    <section className="space-y-4 rounded-md border border-dashed p-3 text-sm" data-administrer-enonce={id}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mb-0 text-base md:text-base font-medium">Administrer cet énoncé</h3>
        <BadgePublicationEnonce publique={publique} publiePar={publiePar} statut={String(carte.enonce.statut)} />
        <Button
          size="sm"
          variant="outline"
          disabled={occupe || (!publique && carte.enonce.statut === "Rejetée")}
          onClick={() => {
            oublierLesErreurs();
            publier.mutate({ id, publique: !publique });
          }}
        >
          {publique ? "Masquer" : "Publier"}
        </Button>
        {!publique && carte.enonce.statut === "Rejetée" && <span className="text-xs text-muted-foreground">Un énoncé rejeté ne se publie pas.</span>}
      </div>

      <div className="space-y-1">
        <h4 className="text-sm md:text-sm font-medium">Relié à ({liens.length})</h4>
        {liens.length === 0 && <p className="text-xs text-muted-foreground">Rien encore.</p>}
        <ul className="space-y-1">
          {liens.map(l => (
            <li key={l.cle} className="flex flex-wrap items-center gap-2" data-lien-enonce={l.cle}>
              <span className="text-xs text-muted-foreground">{l.detail}</span>
              <span>{l.nom}</span>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs"
                disabled={occupe}
                aria-label={`Délier de ${l.nom}`}
                onClick={() => {
                  oublierLesErreurs();
                  delier.mutate({ enonceId: id, ...l.cible, justification: justification.trim() || undefined });
                }}
              >
                <Link2Off className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                Délier
              </Button>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-3">
        <h4 className="text-sm md:text-sm font-medium">Relier à…</h4>
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1 min-w-[10rem]">
            <Label htmlFor={`relier-type-${id}`}>Relier à</Label>
            <Select
              value={type}
              onValueChange={v => {
                setType(v as TypeARelier);
                setQ("");
              }}
            >
              <SelectTrigger id={`relier-type-${id}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TYPES.map(t => (
                  <SelectItem key={t.type} value={t.type}>
                    {t.libelle}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {surUnChamp && (
            <div className="space-y-1 min-w-[8rem]">
              <Label htmlFor={`relier-champ-${id}`}>Côté</Label>
              <Select value={champ} onValueChange={v => setChamp(v as "sujet" | "objet")}>
                <SelectTrigger id={`relier-champ-${id}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sujet">sujet</SelectItem>
                  <SelectItem value="objet">objet</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1 min-w-[12rem] flex-1">
            <Label htmlFor={`relier-q-${id}`}>Chercher</Label>
            <Input id={`relier-q-${id}`} value={q} maxLength={255} onChange={e => setQ(e.target.value)} placeholder={TYPES.find(t => t.type === type)!.aide} />
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor={`relier-j-${id}`}>Justification (facultative)</Label>
          <Input id={`relier-j-${id}`} value={justification} maxLength={5000} onChange={e => setJustification(e.target.value)} />
        </div>
        {cibles.error && <p className="text-xs text-destructive">{cibles.error.message}</p>}
        {recherche && cibles.data?.cibles.length === 0 && !cibles.data.doiSansNotice && <p className="text-xs text-muted-foreground">Aucune fiche trouvée.</p>}
        {cibles.data?.doiSansNotice && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">Aucune notice ne porte {cibles.data.doiSansNotice}.</span>
            <Button
              size="sm"
              variant="outline"
              disabled={occupe}
              onClick={() => {
                oublierLesErreurs();
                creer.mutate({ doi: cibles.data!.doiSansNotice! });
              }}
            >
              Créer la notice depuis OpenAlex
            </Button>
          </div>
        )}
        <ul className="max-h-64 space-y-1 overflow-y-auto">
          {cibles.data?.cibles.map(c => (
            <li key={c.id} className="flex flex-wrap items-center gap-2" data-cible-a-relier={c.id}>
              <Button
                size="sm"
                variant="outline"
                className="h-7 px-2 text-xs"
                disabled={occupe}
                aria-label={`Relier à ${c.libelle}`}
                onClick={() => {
                  oublierLesErreurs();
                  relier.mutate({
                    enonceId: id,
                    type,
                    cibleId: c.id,
                    champ: type === "Article" ? undefined : surUnChamp ? champ : "contexte",
                    justification: justification.trim() || undefined,
                  });
                }}
              >
                <Link2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                Relier
              </Button>
              <span>{c.libelle}</span>
              {c.detail && <span className="text-xs text-muted-foreground">{c.detail}</span>}
            </li>
          ))}
        </ul>
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          {occupe && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
          La valeur d'avant est archivée.
        </p>
        {erreur && <p className="text-destructive">{erreur.message}</p>}
      </div>
    </section>
  );
}

export default AdministrerEnonce;
