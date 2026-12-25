/**
 * Lot R4 : le portrait aux cinq échelles d'une fiche plante, première section de /plantes/:id.
 *
 * La figure est dessinée par la grammaire du site (shared/dessin/) à partir de la spécification que
 * rend figures.portrait ; ce composant ne dessine rien lui-même : il mesure la place, tient l'état de
 * lecture (masquer, exclure, réafficher), ouvre les volets et exporte. Aucune écriture : les
 * commandes ne changent que ce que la page affiche et ce qu'elle peut encore affirmer.
 *
 * Les énoncés du projet reliés à la fiche entrent dans la couronne de leur échelle, en trait N, et dans
 * les exports : pour un visiteur, les énoncés publics au pont accepté (enonces.parObjet) ; pour une
 * session administrateur, tous, ponts candidats compris (sourcesTed.enonces.parFiche). Une plante masquée vue par un visiteur :
 * figures.portrait répond NOT_FOUND, et la section ne s'affiche pas.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { Download, EyeOff, Eye, RotateCcw, Undo2, Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { SigleProvenance } from "@/components/SigleProvenance";
import { ouvrirCarte, ouvrirOrigine, ouvrirPourquoi } from "@/lib/voletsDesLiens";
import {
  PHRASE_DU_RETRAIT,
  VARIABLES_DU_DESSIN,
  apresRetrait,
  appliquer,
  dessinerFrise,
  dessinerPortrait,
  empreinteAffichee,
  etatInitial,
  exporterJson,
  exporterSvg,
  lire,
  nomDEchelle,
  nomDeFichier,
  reafficher,
  toutReafficher,
  type ApresRetrait,
  type Commande,
  type Echelle,
  type EtatDeLecture,
  type Lecture,
  type MarqueLue,
  type SpecPortrait,
} from "@shared/dessin";
import { avecEnonces, enoncesPublicsDeLaFiche } from "@shared/echelles";
import { ENONCES_PAR_PAGE_MAX } from "@shared/enonces";
import { sansAccents } from "@shared/ordreNaturel";
import { STATUT_DE_PROVENANCE, type Provenance } from "@shared/provenance";

const LARGEUR_PAR_DEFAUT = 720;

function telecharger(nom: string, type: string, contenu: string) {
  const url = URL.createObjectURL(new Blob([contenu], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nom;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Les variables du thème, telles que la page les calcule (thème clair ou sombre). */
function variablesResolues(): Record<string, string> {
  const style = getComputedStyle(document.documentElement);
  return Object.fromEntries(VARIABLES_DU_DESSIN.map(v => [v, style.getPropertyValue(v).trim()]));
}

/** La largeur du conteneur, suivie. */
function useLargeur(ref: React.RefObject<HTMLElement | null>): number {
  const [largeur, setLargeur] = useState(LARGEUR_PAR_DEFAUT);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mesurer = () => setLargeur(Math.round(el.clientWidth) || LARGEUR_PAR_DEFAUT);
    mesurer();
    const obs = new ResizeObserver(mesurer);
    obs.observe(el);
    return () => obs.disconnect();
  }, [ref]);
  return largeur;
}

const pluriel = (k: number, un: string, plusieurs = `${un}s`) => `${k} ${k > 1 ? plusieurs : un}`;

/** Une marque par sa clé, dans une lecture. */
function indexDesMarques(lecture: Lecture): Map<string, MarqueLue & { libelleDuGroupe: string; regle: string }> {
  const m = new Map<string, MarqueLue & { libelleDuGroupe: string; regle: string }>();
  for (const c of lecture.couronnes) for (const g of c.groupes) for (const x of g.marques) m.set(x.marque.cle, { ...x, libelleDuGroupe: g.groupe.libelle, regle: g.groupe.regle });
  return m;
}

function DessinSvg({ svg, className, etiquette }: { svg: string; className?: string; etiquette?: string }) {
  // Le SVG vient de la grammaire du site (shared/dessin/), qui échappe chaque texte.
  return <div className={className} data-dessin={etiquette} dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function PortraitCinqEchelles({ plantId }: { plantId: number }) {
  const { user } = useAuth();
  const admin = user?.role === "admin";
  const portrait = trpc.figures.portrait.useQuery({ type: "plante", id: plantId }, { retry: false, staleTime: 5 * 60_000, refetchOnWindowFocus: false });
  const enonces = trpc.sourcesTed.enonces.parFiche.useQuery({ type: "plante", id: plantId }, { enabled: admin && !!portrait.data, retry: false, refetchOnWindowFocus: false });
  // Demandés en même temps que le portrait (même envoi) : la figure n'est pas redessinée après coup.
  const publics = trpc.enonces.parObjet.useQuery({ type: "plante", id: plantId, limite: ENONCES_PAR_PAGE_MAX }, { enabled: !admin, retry: false, staleTime: 5 * 60_000, refetchOnWindowFocus: false });
  const spec: SpecPortrait | null = useMemo(() => {
    if (!portrait.data) return null;
    const s = portrait.data as SpecPortrait;
    if (admin) return enonces.data ? avecEnonces(s, enonces.data) : s;
    return publics.data ? avecEnonces(s, enoncesPublicsDeLaFiche(publics.data.lignes), { publics: true }) : s;
  }, [portrait.data, enonces.data, publics.data, admin]);

  if (portrait.error) {
    if (portrait.error.data?.code === "NOT_FOUND") return null;
    return (
      <section className="rounded-lg border p-4 mb-6" aria-labelledby="portrait-titre">
        <h2 id="portrait-titre" className="text-lg font-semibold">
          Portrait aux cinq échelles
        </h2>
        <p className="text-sm text-muted-foreground mt-1">Le portrait ne peut pas être lu pour l'instant.</p>
      </section>
    );
  }
  return (
    <section className="rounded-lg border bg-card p-4 md:p-6 mb-6 space-y-4" aria-labelledby="portrait-titre" data-portrait-cinq-echelles={plantId}>
      {spec ? (
        <Portrait key={`${spec.centre.id}:${spec.instantane}:${spec.bord?.enonces.length ?? 0}:${spec.lignes.length}`} spec={spec} admin={admin} />
      ) : (
        <>
          <EnTete spec={null} admin={admin} />
          <p className="text-sm text-muted-foreground flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Chargement du portrait…
          </p>
        </>
      )}
      {!admin && publics.data && publics.data.suivant !== null && (
        <p className="text-sm text-muted-foreground">
          Le portrait place les {publics.data.lignes.length} premiers énoncés publics de cette fiche, sur {publics.data.total}.
        </p>
      )}
    </section>
  );
}

function EnTete({ spec, admin, vignette }: { spec: SpecPortrait | null; admin: boolean; vignette?: string }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-start gap-3 min-w-0">
        {vignette && <DessinSvg svg={vignette} className="shrink-0 mt-1" etiquette="vignette" />}
        <div className="min-w-0">
          <h2 id="portrait-titre" className="text-lg font-semibold flex flex-wrap items-center gap-2">
            Portrait aux cinq échelles
            {admin && spec?.centre.masquee && <Badge variant="outline">masquée</Badge>}
          </h2>
          <p className="text-sm text-muted-foreground">Ce que la base relie à cette fiche, rangé par échelle. Chaque trait dit d'où il vient.</p>
        </div>
      </div>
      <Link href="/lire-une-figure" className="text-sm text-primary hover:underline">
        Comment lire cette figure
      </Link>
    </div>
  );
}

function Portrait({ spec, admin }: { spec: SpecPortrait; admin: boolean }) {
  const [, naviguer] = useLocation();
  const [etat, setEtat] = useState<EtatDeLecture>(() => etatInitial(spec));
  const [retrait, setRetrait] = useState<ApresRetrait | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [couronneOuverte, setCouronneOuverte] = useState<Echelle | null>(null);
  const [filtre, setFiltre] = useState("");
  const zone = useRef<HTMLDivElement | null>(null);
  const liste = useRef<HTMLDivElement | null>(null);
  const largeur = useLargeur(zone);

  const lecture = useMemo(() => lire(spec, etat), [spec, etat]);
  const marques = useMemo(() => indexDesMarques(lecture), [lecture]);
  const figure = useMemo(() => dessinerPortrait(spec, { nom: "figure", largeur }, etat), [spec, largeur, etat]);
  const vignette = useMemo(() => dessinerPortrait(spec, "vignette", etat), [spec, etat]);
  const frise = useMemo(() => dessinerFrise(spec, Math.min(largeur, 720), etat), [spec, largeur, etat]);
  const temoins = useMemo(() => new Map(spec.temoins.map(t => [t.id, t])), [spec]);

  const sigles = useMemo(() => {
    const presents = new Set(spec.lignes.map(l => l.provenance));
    return (["V", "N", "L", "B", "H", "P"] as Provenance[]).filter(s => presents.has(s));
  }, [spec]);
  const couches = useMemo(() => spec.couronnes.flatMap(c => c.groupes.filter(g => g.calculee && g.total > 0).map(g => ({ echelle: c.echelle, groupe: g }))), [spec]);

  function commander(commande: Commande) {
    const suivant = appliquer(spec, etat, commande);
    if (suivant === etat) return;
    const avant = lecture;
    setEtat(suivant);
    if (commande.action === "exclure" || commande.action === "reinclure") {
      setRetrait(apresRetrait(spec, avant, lire(spec, suivant)));
      setMessage(null);
    } else {
      setMessage(commande.action === "masquer" ? "Masqué : aucun compte ne change." : "Démasqué.");
    }
  }

  function annuler() {
    const r = reafficher(spec, etat);
    if (r.identique === null) {
      setMessage("Rien à réafficher : aucune commande.");
      return;
    }
    setEtat(r.etat);
    setRetrait(null);
    const court = empreinteAffichee(lire(spec, r.etat));
    setMessage(r.identique ? `Lecture précédente rétablie : empreinte identique (${court}).` : `Lecture précédente rétablie : empreinte différente (${court}).`);
  }

  function toutAnnuler() {
    setEtat(toutReafficher(spec));
    setRetrait(null);
    setMessage(`Première lecture rétablie ; l'historique est vidé (empreinte ${empreinteAffichee(lire(spec, toutReafficher(spec)))}).`);
  }

  function ouvrirMarque(cle: string, retour: HTMLElement | null) {
    const m = marques.get(cle);
    if (!m) return;
    const x = m.marque;
    if (x.type === "énoncé") return ouvrirCarte({ id: Number(x.id), retour });
    if (x.dansLaVue) return ouvrirPourquoi({ a: { type: "plante", id: spec.centre.id }, b: { type: x.type, id: Number(x.id) }, contexte: { groupe: m.libelleDuGroupe, objet: x.nom }, retour });
    ouvrirOrigine({
      contexte: { fiche: spec.centre.nom, groupe: m.libelleDuGroupe, regle: m.regle },
      marque: { type: x.type, nom: x.nom, adresse: x.adresse, sigle: x.sigle, details: x.details, origine: x.origine },
      lignes: m.lignes.map(l => {
        const t = l.temoin !== null ? temoins.get(l.temoin) : undefined;
        return { table: l.table, ligne: l.ligne, provenance: l.provenance, temoin: t ? { id: t.id, titre: t.titre, annee: t.annee, adresse: t.adresse } : null };
      }),
      retour,
    });
  }

  function ouvrirListe(echelle: Echelle) {
    setCouronneOuverte(echelle);
    requestAnimationFrame(() => liste.current?.scrollIntoView({ block: "nearest" }));
  }

  function surLaFigure(e: React.MouseEvent<HTMLDivElement>) {
    const cible = e.target as Element;
    const marque = cible.closest("[data-marque]");
    if (marque) return ouvrirMarque(marque.getAttribute("data-marque")!, zone.current);
    const couronne = cible.closest("[data-couronne], [data-autres]");
    if (couronne) return ouvrirListe((couronne.getAttribute("data-couronne") ?? couronne.getAttribute("data-autres")) as Echelle);
  }

  function surLaFrise(e: React.MouseEvent<HTMLDivElement>) {
    const point = (e.target as Element).closest("[data-temoin]");
    const adresse = point?.getAttribute("data-adresse");
    if (adresse) naviguer(adresse);
  }

  const exporterLaPlanche = () => telecharger(nomDeFichier(spec, "svg"), "image/svg+xml", exporterSvg(dessinerPortrait(spec, "planche", etat), variablesResolues()));
  const exporterLeJson = () => telecharger(nomDeFichier(spec, "json"), "application/json", exporterJson(spec, etat));

  const temoinsActifs = lecture.temoins.filter(t => !t.exclu).length;
  const ouverte = couronneOuverte ? lecture.couronnes.find(c => c.echelle === couronneOuverte) ?? null : null;
  const motif = sansAccents(filtre.trim());
  const bord = spec.bord?.enonces ?? [];

  return (
    <>
      <EnTete spec={spec} admin={admin} vignette={vignette} />

      <p className="text-xs text-muted-foreground" data-comptes-du-portrait>
        {pluriel(lecture.avecAppui, "marque")} avec appui
        {lecture.sansAppui > 0 && <> · {pluriel(lecture.sansAppui, "marque")} sans appui dans cette lecture</>}
        {lecture.masquees > 0 && <> · {pluriel(lecture.masquees, "masquée")}, {lecture.masquees > 1 ? "comptées" : "comptée"}</>} ·{" "}
        {temoinsActifs === spec.temoins.length ? pluriel(spec.temoins.length, "témoin") : `${pluriel(temoinsActifs, "témoin")} dans le calcul sur ${spec.temoins.length}`} ·{" "}
        {pluriel(spec.lignes.length, "ligne")} de la base · empreinte <span data-empreinte>{empreinteAffichee(lecture)}</span>
      </p>

      <div ref={zone} tabIndex={-1} className="w-full max-w-[720px] mx-auto outline-none cursor-default [&_[data-marque]]:cursor-pointer [&_[data-couronne]]:cursor-pointer [&_[data-autres]]:cursor-pointer" onClick={surLaFigure}>
        <DessinSvg svg={figure} etiquette="figure" />
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Les listes des couronnes">
        {lecture.couronnes.map(c => (
          <Button
            key={c.echelle}
            type="button"
            size="sm"
            variant={couronneOuverte === c.echelle ? "default" : "outline"}
            aria-expanded={couronneOuverte === c.echelle}
            data-liste-couronne={c.echelle}
            onClick={() => (couronneOuverte === c.echelle ? setCouronneOuverte(null) : ouvrirListe(c.echelle))}
          >
            {nomDEchelle(c.echelle)} · {c.avecAppui}
          </Button>
        ))}
      </div>

      {ouverte && (
        <div ref={liste} className="rounded-md border p-3 space-y-3" data-liste-des-marques={ouverte.echelle}>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h3 className="text-sm font-semibold">
              {nomDEchelle(ouverte.echelle)} : {pluriel(ouverte.avecAppui, "marque")} avec appui
            </h3>
            <label className="text-xs text-muted-foreground flex flex-col gap-1">
              Filtrer par nom
              <Input value={filtre} onChange={e => setFiltre(e.target.value)} className="h-8 w-56 max-w-full" />
            </label>
          </div>
          {ouverte.couronne.lacune && <p className="text-sm text-muted-foreground">{ouverte.couronne.lacune.phrase}</p>}
          {ouverte.couronne.voile.map(v => (
            <p key={v} className="text-xs text-muted-foreground italic">
              {v}
            </p>
          ))}
          {ouverte.groupes.map(g =>
            g.groupe.genre === "liste" ? (
              g.groupe.liste && g.groupe.liste.total > 0 ? (
                <details key={g.groupe.cle} className="text-sm">
                  <summary className="cursor-pointer">
                    {g.groupe.libelle} — {g.groupe.liste.phrase}
                  </summary>
                  <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                    {g.groupe.liste.elements.map(e => (
                      <li key={String(e.id)}>
                        {e.adresse ? (
                          <Link href={e.adresse} className="text-primary hover:underline">
                            {e.nom}
                          </Link>
                        ) : (
                          e.nom
                        )}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null
            ) : g.marques.length === 0 ? null : (
              <div key={g.groupe.cle} className="space-y-1" data-groupe={g.groupe.cle}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">
                    {g.groupe.libelle}{" "}
                    <span className="text-muted-foreground font-normal">
                      ({g.groupe.total}
                      {g.groupe.calculee ? ", calculé" : ""})
                    </span>
                  </p>
                  {g.dessine && (
                    <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => commander({ action: g.masque ? "demasquer" : "masquer", cible: { genre: "groupe", cle: g.groupe.cle } })}>
                      {g.masque ? "démasquer le groupe" : "masquer le groupe"}
                    </Button>
                  )}
                </div>
                {g.groupe.regle && <p className="text-xs text-muted-foreground">{g.groupe.regle}</p>}
                {!g.dessine && <p className="text-xs text-muted-foreground">Couche calculée éteinte : ses marques ne sont ni dessinées ni comptées.</p>}
                <ul className="divide-y text-sm">
                  {g.marques
                    .filter(m => !motif || sansAccents(m.marque.nom).includes(motif))
                    .map(m => (
                      <li key={m.marque.cle} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1" data-marque-liste={m.marque.cle}>
                        <SigleProvenance provenance={m.sigle ?? m.marque.sigle} />
                        <button type="button" className="text-left text-primary hover:underline" onClick={e => ouvrirMarque(m.marque.cle, e.currentTarget)}>
                          {m.marque.nom}
                        </button>
                        <span className="text-xs text-muted-foreground">
                          {pluriel(m.temoins.length, "témoin")}
                          {!m.appui && " · sans appui"}
                          {m.masquee && " · masquée, comptée"}
                        </span>
                        {m.marque.adresse && (
                          <Link href={m.marque.adresse} className="text-xs text-muted-foreground hover:underline">
                            fiche
                          </Link>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs ml-auto"
                          aria-label={`${m.masquee ? "Démasquer" : "Masquer"} ${m.marque.nom}`}
                          onClick={() => commander({ action: m.masquee ? "demasquer" : "masquer", cible: { genre: "marque", cle: m.marque.cle } })}
                        >
                          {m.masquee ? <Eye className="h-3.5 w-3.5" aria-hidden="true" /> : <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />}
                        </Button>
                      </li>
                    ))}
                </ul>
                {g.groupe.nextOffset !== null && (
                  <p className="text-xs text-muted-foreground">
                    Les {g.groupe.total - g.groupe.marques.length} marques suivantes de ce groupe ne sont pas chargées (1 000 par page).
                  </p>
                )}
              </div>
            )
          )}
        </div>
      )}

      {bord.length > 0 && (
        <div className="rounded-md border border-dashed p-3 text-sm space-y-1" data-au-bord>
          <p className="font-medium">Au bord : {pluriel(bord.length, "énoncé")} sans échelle renseignée</p>
          <ul className="flex flex-wrap gap-2">
            {bord.map(e => (
              <li key={e.id}>
                <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={ev => ouvrirCarte({ id: e.id, retour: ev.currentTarget })}>
                  {e.cle} <span className="ml-1 text-muted-foreground">pont {e.sigle}</span>
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Les témoins</h3>
        <div className="w-full max-w-[720px] [&_[data-temoin]]:cursor-pointer" onClick={surLaFrise}>
          <DessinSvg svg={frise} etiquette="frise" />
        </div>
        {spec.temoins.length > 0 && (
          <details className="text-sm" data-liste-des-temoins>
            <summary className="cursor-pointer">La liste des {pluriel(spec.temoins.length, "témoin")} : exclure du calcul, masquer</summary>
            <ul className="mt-2 divide-y">
              {lecture.temoins.map(t => (
                <li key={t.temoin.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1" data-temoin-liste={t.temoin.id}>
                  <span className="text-xs text-muted-foreground w-12">{t.temoin.annee ?? "s. d."}</span>
                  <Link href={t.temoin.adresse} className={`text-primary hover:underline ${t.exclu ? "line-through" : ""}`}>
                    {t.temoin.titre}
                  </Link>
                  <span className="text-xs text-muted-foreground">
                    {pluriel(t.marques, "marque")}
                    {t.temoin.traite && ` · en traite (${t.temoin.traite})`}
                    {t.masque && " · masqué, compté"}
                  </span>
                  <span className="ml-auto flex flex-wrap gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      data-exclure-temoin={t.temoin.id}
                      onClick={() => commander({ action: t.exclu ? "reinclure" : "exclure", cible: { genre: "temoin", id: t.temoin.id } })}
                    >
                      {t.exclu ? "réinclure" : "exclure du calcul"}
                    </Button>
                    <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => commander({ action: t.masque ? "demasquer" : "masquer", cible: { genre: "temoin", id: t.temoin.id } })}>
                      {t.masque ? "démasquer" : "masquer"}
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      <div className="space-y-2" data-commandes-du-portrait>
        <h3 className="text-sm font-semibold">Lire autrement</h3>
        <div className="flex flex-wrap items-center gap-2">
          {sigles.map(s => {
            const exclu = etat.exclus.sigles.includes(s);
            return (
              <Button key={s} type="button" size="sm" variant={exclu ? "default" : "outline"} className="h-8 text-xs" data-exclure-sigle={s} onClick={() => commander({ action: exclu ? "reinclure" : "exclure", cible: { genre: "sigle", sigle: s } })}>
                {exclu ? "réinclure" : "exclure"} les lignes {s} ({STATUT_DE_PROVENANCE[s]})
              </Button>
            );
          })}
        </div>
        {couches.length > 0 && (
          <ul className="space-y-1 text-sm">
            {couches.map(({ groupe: g }) => {
              const eteinte = etat.exclus.couches.includes(g.cle);
              return (
                <li key={g.cle} className="flex flex-wrap items-center gap-2" data-couche={g.cle}>
                  <span className="text-muted-foreground">{g.mention ?? g.libelle}</span>
                  <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => commander({ action: eteinte ? "reinclure" : "exclure", cible: { genre: "couche", cle: g.cle } })}>
                    {eteinte ? "afficher" : "éteindre"}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" className="h-8" onClick={annuler} disabled={etat.historique.length === 0} data-reafficher>
            <Undo2 className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> Réafficher
          </Button>
          <Button type="button" size="sm" variant="ghost" className="h-8" onClick={toutAnnuler} disabled={etat.historique.length === 0}>
            <RotateCcw className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> Tout réafficher
          </Button>
          <span className="flex-1" />
          <Button type="button" size="sm" variant="outline" className="h-8" onClick={exporterLaPlanche} data-exporter="svg">
            <Download className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> SVG
          </Button>
          <Button type="button" size="sm" variant="outline" className="h-8" onClick={exporterLeJson} data-exporter="json">
            <Download className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> JSON
          </Button>
        </div>
        {message && (
          <p className="text-sm" role="status" data-message-du-portrait>
            {message}
          </p>
        )}
      </div>

      {retrait && <PanneauApresRetrait retrait={retrait} admin={admin} />}
    </>
  );
}

function PanneauApresRetrait({ retrait, admin }: { retrait: ApresRetrait; admin: boolean }) {
  return (
    <div className="rounded-md border p-3 space-y-2 text-sm" role="status" data-apres-retrait>
      <h3 className="font-semibold">Après retrait</h3>
      <p className="text-muted-foreground">{PHRASE_DU_RETRAIT}</p>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {retrait.couronnes.map(c => (
          <li key={c.echelle} data-couronne-apres={c.echelle}>
            {nomDEchelle(c.echelle)} : {c.avant} → {c.apres}
          </li>
        ))}
      </ul>
      {retrait.touchees.length > 0 && (
        <ul className="space-y-1">
          {retrait.touchees.map(t => (
            <li key={t.marque.cle} className="text-xs">
              <span className="font-medium">{t.marque.nom}</span> ({nomDEchelle(t.echelle)}) : {t.phrase}
              {admin && t.marque.type !== "énoncé" && " Les énoncés du projet qui la visent restent dans leur couronne."}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default PortraitCinqEchelles;
