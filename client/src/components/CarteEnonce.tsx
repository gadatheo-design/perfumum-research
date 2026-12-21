/**
 * Lot R1, partie 2 : la carte d'un énoncé des notes de Ted (administration seulement).
 *
 * Elle montre l'affirmation ; le sujet, le prédicat et l'objet, chacun lié à sa fiche s'il est
 * relié ; le statut, le niveau de preuve, la confiance, la date de vérification et les autres
 * champs non vides ; puis ses appuis (articles, documents), ses ponts (V accepté, P proposé,
 * « rejeté ») et ses voisins, calculés (D) : même sujet écrit, même objet relié.
 *
 * « comparer » sur un voisin ouvre une comparaison champ à champ, en deux colonnes, faite ici à
 * partir des deux cartes ; une ligne qui diffère porte le signe « ≠ ».
 *
 * Elle s'ouvre par l'état partagé (client/src/lib/voletsDesLiens.ts) : depuis « Liens et
 * provenance », depuis le volet « Pourquoi ce lien ? », depuis l'atelier de la page d'un article.
 * Elle n'appelle sa procédure (une adminProcedure) que pour une session d'administrateur.
 */
import { useRef, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, Columns2, Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SigleProvenance } from "@/components/SigleProvenance";
import { useAuth } from "@/_core/hooks/useAuth";
import { ouvrirCarte, type DemandeCarte } from "@/lib/voletsDesLiens";
import {
  CHAMPS_DE_LA_CARTE,
  comparerCartes,
  texteDuChamp,
  type CarteDEnonce,
  type FicheLieeALEnonce,
  type VoisinDEnonce,
} from "@shared/enonces";

/** Toujours montrés, « non renseigné » quand ils sont vides. */
const CHAMPS_TOUJOURS = new Set(["statut", "niveauPreuve", "confiance", "dateVerification"]);
/** Montrés à part, en tête. */
const CHAMPS_DE_TETE = new Set(["assertion", "sujet", "predicat", "objet"]);

/** Un bouton qui ouvre la carte d'un énoncé (administration). */
export function BoutonCarteEnonce({ id, children, className }: { id: number; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      className={className ?? "text-left text-primary hover:underline"}
      data-bouton-carte={id}
      onClick={e => ouvrirCarte({ id, retour: e.currentTarget })}
    >
      {children}
    </button>
  );
}

function ValeurLiee({ texte, fiche }: { texte: string | null; fiche: FicheLieeALEnonce | null }) {
  const t = texte?.trim() ? texte : null;
  if (!fiche) return <span>{t ?? <span className="text-muted-foreground">non renseigné</span>}</span>;
  const nom = fiche.nom ?? `${fiche.type} ${fiche.id}`;
  return (
    <span>
      {t ?? nom}{" "}
      {fiche.adresse ? (
        <Link href={fiche.adresse} className="text-primary hover:underline text-xs">
          (fiche : {nom})
        </Link>
      ) : (
        <span className="text-xs text-muted-foreground">(relié : {nom})</span>
      )}
    </span>
  );
}

function valeurDuChamp(carte: CarteDEnonce, champ: string): string | null {
  if (champ === "dateVerification") return texteDuChamp(carte.enonce.dateVerification) ?? texteDuChamp(carte.enonce.dateVerificationTexte);
  return texteDuChamp(carte.enonce[champ]);
}

function ListeDeVoisins({
  titre,
  voisins,
  onComparer,
}: {
  titre: string;
  voisins: { total: number; enonces: VoisinDEnonce[] };
  onComparer: (id: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <h4 className="flex flex-wrap items-center gap-2 text-sm font-medium">
        {titre}
        <SigleProvenance provenance="D" avecStatut />
        <span className="text-xs font-normal text-muted-foreground">
          {voisins.total > voisins.enonces.length ? `${voisins.enonces.length} sur ${voisins.total}` : voisins.total}
        </span>
      </h4>
      {voisins.enonces.length === 0 ? (
        <p className="text-xs text-muted-foreground">Aucun.</p>
      ) : (
        <ul className="space-y-1.5">
          {voisins.enonces.map(v => (
            <li key={v.id} className="rounded border p-2 text-sm space-y-1" data-voisin={v.id}>
              <div className="flex flex-wrap items-center gap-2">
                <BoutonCarteEnonce id={v.id} className="font-mono text-xs text-primary hover:underline">
                  {v.cle}
                </BoutonCarteEnonce>
                <Badge variant="outline" className="text-[11px]">
                  {v.statut}
                </Badge>
                {v.echelle && <span className="text-xs text-muted-foreground">{v.echelle}</span>}
                <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs ml-auto" onClick={() => onComparer(v.id)}>
                  <Columns2 className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                  comparer
                </Button>
              </div>
              <p className="text-xs leading-snug">{v.affirmation}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Comparaison({ carte, autreId, onRetour }: { carte: CarteDEnonce; autreId: number; onRetour: () => void }) {
  const admin = useAuth().user?.role === "admin";
  const { data: autre, isLoading, error } = trpc.sourcesTed.enonces.carte.useQuery({ id: autreId }, { enabled: admin, retry: false, staleTime: 60_000 });
  return (
    <div className="space-y-3" data-comparaison>
      <Button type="button" variant="outline" size="sm" onClick={onRetour}>
        <ArrowLeft className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
        Revenir à la carte
      </Button>
      {isLoading && <p className="text-sm text-muted-foreground">Chargement…</p>}
      {error && <p className="text-sm text-muted-foreground">Cet énoncé ne peut pas être lu.</p>}
      {autre && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <caption className="text-left text-xs text-muted-foreground pb-2">
              Champ à champ ; « ≠ » marque une valeur différente. Comparaison calculée ici, rien n'est enregistré.
            </caption>
            <thead>
              <tr className="border-b text-left">
                <th scope="col" className="py-1 pr-2 font-medium">Champ</th>
                <th scope="col" className="py-1 px-1 w-6"><span className="sr-only">Différence</span></th>
                <th scope="col" className="py-1 px-2 font-mono text-xs">{carte.enonce.cle}</th>
                <th scope="col" className="py-1 pl-2 font-mono text-xs">{autre.enonce.cle}</th>
              </tr>
            </thead>
            <tbody>
              {comparerCartes(carte.enonce, autre.enonce).map(l => (
                <tr key={l.champ} className={`border-b align-top ${l.differe ? "bg-amber-50 dark:bg-amber-950/30" : ""}`} data-champ={l.champ} data-differe={l.differe ? "oui" : "non"}>
                  <th scope="row" className="py-1 pr-2 text-left font-normal text-muted-foreground">{l.libelle}</th>
                  <td className="py-1 px-1 text-center font-semibold" aria-label={l.differe ? "différent" : "identique"}>
                    {l.differe ? "≠" : ""}
                  </td>
                  <td className="py-1 px-2 break-words">{l.a ?? <span className="text-muted-foreground">—</span>}</td>
                  <td className="py-1 pl-2 break-words">{l.b ?? <span className="text-muted-foreground">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ContenuDeLaCarte({ id }: { id: number }) {
  const admin = useAuth().user?.role === "admin";
  const { data: carte, isLoading, error } = trpc.sourcesTed.enonces.carte.useQuery({ id }, { enabled: admin, retry: false, staleTime: 60_000 });
  const [comparerAvec, setComparerAvec] = useState<number | null>(null);

  if (isLoading)
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Chargement…
      </p>
    );
  if (error || !carte) return <p className="text-sm text-muted-foreground">Cet énoncé ne peut pas être lu.</p>;
  if (comparerAvec !== null) return <Comparaison carte={carte} autreId={comparerAvec} onRetour={() => setComparerAvec(null)} />;

  const autres = CHAMPS_DE_LA_CARTE.filter(c => !CHAMPS_DE_TETE.has(c.champ)).filter(c => CHAMPS_TOUJOURS.has(c.champ) || valeurDuChamp(carte, c.champ) !== null);
  return (
    <div className="space-y-5 text-sm">
      <p className="text-base leading-snug" data-affirmation>
        {carte.enonce.assertion}
      </p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <dt className="text-muted-foreground">Sujet</dt>
        <dd>
          <ValeurLiee texte={texteDuChamp(carte.enonce.sujet)} fiche={carte.sujetLie} />
        </dd>
        <dt className="text-muted-foreground">Prédicat</dt>
        <dd>{texteDuChamp(carte.enonce.predicat) ?? <span className="text-muted-foreground">non renseigné</span>}</dd>
        <dt className="text-muted-foreground">Objet</dt>
        <dd>
          <ValeurLiee texte={texteDuChamp(carte.enonce.objet)} fiche={carte.objetLie} />
        </dd>
      </dl>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        {autres.map(c => (
          <div key={c.champ} className="contents">
            <dt className="text-muted-foreground">{c.libelle}</dt>
            <dd className="break-words whitespace-pre-line">{valeurDuChamp(carte, c.champ) ?? <span className="text-muted-foreground">non renseigné</span>}</dd>
          </div>
        ))}
      </dl>

      <section className="space-y-2">
        <h3 className="font-semibold">Ses appuis</h3>
        {carte.articles.length === 0 && carte.documents.length === 0 && <p className="text-xs text-muted-foreground">Aucun article, aucun document.</p>}
        {carte.articles.length > 0 && (
          <ul className="space-y-1">
            {carte.articles.map(a => (
              <li key={a.id} className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted-foreground">Article</span>
                <Link href={a.adresse} className="text-primary hover:underline">
                  {a.titre || "Sans titre"}
                </Link>
                {a.annee && <span className="text-xs text-muted-foreground">{a.annee}</span>}
                {a.masquee && <Badge variant="secondary">masquée</Badge>}
              </li>
            ))}
          </ul>
        )}
        {carte.documents.length > 0 && (
          <ul className="space-y-1">
            {carte.documents.map(d => (
              <li key={d.id} className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted-foreground">Document</span>
                <Link href={d.adresse} className="text-primary hover:underline">
                  {d.titre}
                </Link>
                {d.type && <span className="text-xs text-muted-foreground">{d.type}</span>}
                <Badge variant="outline" className="text-[11px]">
                  {d.statut}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="font-semibold">Ses ponts vers les fiches du site</h3>
        {carte.ponts.length === 0 ? (
          <p className="text-xs text-muted-foreground">Aucun rapprochement.</p>
        ) : (
          <ul className="space-y-1">
            {carte.ponts.map(p => (
              <li key={p.id} className="flex flex-wrap items-center gap-2" data-pont={p.id}>
                {p.sigle ? <SigleProvenance provenance={p.sigle} avecStatut /> : <Badge variant="outline">rejeté</Badge>}
                <span className="text-xs text-muted-foreground">{p.champ}</span>
                {p.adresse ? (
                  <Link href={p.adresse} className="text-primary hover:underline">
                    {p.cibleLibelle ?? `${p.cibleType} ${p.cibleId}`}
                  </Link>
                ) : (
                  <span className={p.sigle ? "" : "text-muted-foreground line-through"}>{p.cibleLibelle ?? `${p.cibleType} ${p.cibleId ?? ""}`}</span>
                )}
                <span className="text-xs text-muted-foreground">
                  {p.cibleType} · {p.methode}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="font-semibold">Ses voisins</h3>
        <p className="text-xs text-muted-foreground">Calculés à l'ouverture de la carte, jamais enregistrés : ce sont des rapprochements, pas des liens établis.</p>
        <ListeDeVoisins titre="Même sujet écrit" voisins={carte.voisins.memeSujet} onComparer={setComparerAvec} />
        <ListeDeVoisins titre="Même objet relié" voisins={carte.voisins.memeObjet} onComparer={setComparerAvec} />
      </section>
    </div>
  );
}

/** La carte : affichée par l'hôte (VoletsDesLiens) quand une demande est ouverte, pour l'administration. */
export function CarteEnonce({ demande, onFermer }: { demande: DemandeCarte | null; onFermer: () => HTMLElement | null }) {
  // L'hôte est monté une fois, dans App.tsx, hors des pages : fermée, la carte ne demande rien au
  // serveur. Le hook useAuth lirait auth.me dès le démarrage, et l'en-tête de chaque page le relirait
  // (réponse déjà « périmée ») : une requête de plus par page ouverte, que le limiteur de débit compte.
  const { data: moi } = trpc.auth.me.useQuery(undefined, { enabled: !!demande, staleTime: Infinity, retry: false, refetchOnWindowFocus: false });
  const admin = moi?.role === "admin";
  const retour = useRef<HTMLElement | null>(null);
  if (demande) retour.current = demande.retour;
  const ouverte = !!demande && admin;
  return (
    <Dialog open={ouverte} onOpenChange={o => (!o ? onFermer() : undefined)}>
      <DialogContent
        data-volet-des-liens="carte"
        className="sm:max-w-3xl max-h-[90vh] overflow-y-auto"
        onCloseAutoFocus={e => {
          e.preventDefault();
          if (retour.current?.isConnected) retour.current.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Carte d'un énoncé</DialogTitle>
          <DialogDescription>Notes de Ted : visibles de l'administration seulement.</DialogDescription>
        </DialogHeader>
        {ouverte && <ContenuDeLaCarte key={demande.id} id={demande.id} />}
      </DialogContent>
    </Dialog>
  );
}

export default CarteEnonce;
