/**
 * Lot X1 : le fil d'enquête. Un seul tiroir, monté dans App.tsx : on l'ouvre depuis l'explorateur, et
 * depuis toute page dès que le fil n'est pas vide. Fermé, il ne demande rien au serveur. Chaque objet
 * ouvert depuis l'explorateur y laisse une étape, avec l'adresse complète de sa vue ; les épingles
 * gardent des objets de côté. Tout vit dans cet onglet (sessionStorage) : rien ne part au serveur.
 */
import { useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { Download, Footprints, PinOff, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { pluriel, telecharger } from "@/components/DessinSvg";
import { changerLEnquete, direLesEpingles, ouvrirLeFil, useEnquete, useFilOuvert } from "@/lib/enquete";
import { couperApres, enJson, enMarkdown, enquetePublique, enqueteVide, lireEnquete, type Enquete } from "@shared/enquete";
import { adresseDeLaSelection, estUnCentre, relationsComparables, selectionParDefaut } from "@shared/exploration";
import { libelleDUnObjet } from "@shared/objets";

const heureLisible = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
};

/** Le bouton qui ouvre le tiroir, avec ses comptes. */
export function BoutonDuFil() {
  const { etapes, epingles } = useEnquete();
  return (
    <Button type="button" size="sm" variant="ghost" className="h-8" data-ouvrir-le-fil onClick={() => ouvrirLeFil(true)}>
      <Footprints className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> Fil d'enquête{etapes.length > 0 && ` · ${etapes.length}`}
      {epingles.length > 0 && ` · ${pluriel(epingles.length, "épingle")}`}
    </Button>
  );
}

/** Sur toute page, quand le fil n'est pas vide : une ligne en haut, avec la dernière étape. */
export function FilSurToutePage() {
  const { etapes } = useEnquete();
  const [location] = useLocation();
  if (!etapes.length) return null;
  const derniere = etapes[etapes.length - 1];
  const ici = new URL(derniere.adresse, window.location.origin).pathname === location;
  return (
    <div className="border-b bg-muted/40" data-fil-sur-la-page>
      <div className="container flex flex-wrap items-center gap-x-3 gap-y-1 py-1 text-sm">
        <BoutonDuFil />
        <span className="min-w-0 truncate text-xs text-muted-foreground">
          {ici ? "vous êtes à la dernière étape : " : "dernière étape : "}
          {ici ? <bdi dir="auto">{derniere.nom}</bdi> : (
            <Link href={derniere.adresse} className="text-primary hover:underline">
              <bdi dir="auto">{derniere.nom}</bdi>
            </Link>
          )}
        </span>
      </div>
    </div>
  );
}

/** Deux épingles publiques, côte à côte dans l'explorateur ; des comptes, pas une figure. */
function ComparerDeuxEpingles({ epingles, fermer }: { epingles: Enquete["epingles"]; fermer: () => void }) {
  const [choisies, setChoisies] = useState<string[]>([]);
  const cle = (e: { type: string; id: number | string }) => `${e.type}:${e.id}`;
  const comparables = epingles.filter(e => !e.prive && typeof e.id === "number" && relationsComparables(e.type, e.type).length > 0);
  if (comparables.length < 2) return null;
  const [a, b] = choisies.flatMap(c => comparables.filter(e => cle(e) === c)).map(e => ({ type: e.type, id: Number(e.id) }));
  const relation = a && b ? relationsComparables(a.type, b.type)[0] : undefined;
  return (
    <fieldset className="space-y-1 rounded-md border p-2" data-comparer-deux-epingles>
      <legend className="text-xs font-semibold px-1">Comparer deux épingles</legend>
      {comparables.map(e => (
        <label key={cle(e)} className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={choisies.includes(cle(e))} data-choisir-l-epingle={cle(e)} onChange={x => setChoisies(l => (x.target.checked ? [...l, cle(e)].slice(-2) : l.filter(c => c !== cle(e))))} />
          <bdi dir="auto">{e.nom}</bdi>
        </label>
      ))}
      {/* Lot X2d : la comparaison s'ouvre sur la liste, où chaque ligne porte « suivre » ; pour une plante ou une molécule, elle s'écrit. */}
      {a && b && relation && estUnCentre(a.type) && (
        <Link href={adresseDeLaSelection({ ...selectionParDefaut({ type: a.type, id: a.id }), rendu: "liste", comparaison: { a, b, relation, suivi: null } }, true)} className="text-xs text-primary hover:underline" onClick={fermer} data-comparer-les-epingles>
          comparer ces deux fiches
        </Link>
      )}
      {a && b && !relation && <p className="text-xs text-muted-foreground">Ces deux fiches n'ont pas de relation en commun à compter.</p>}
    </fieldset>
  );
}

export function FilDEnquete() {
  const enquete = useEnquete();
  const ouvert = useFilOuvert();
  const setOuvert = ouvrirLeFil;
  const [message, setMessage] = useState<string | null>(null);
  const fichier = useRef<HTMLInputElement | null>(null);
  const { etapes, epingles } = enquete;
  const vide = !etapes.length && !epingles.length;

  const remplacer = (e: Enquete) => {
    changerLEnquete(() => e);
    direLesEpingles();
  };
  const { enquete: publique, laissees } = enquetePublique(enquete);
  const exporter = (format: "md" | "json", complet = false) => {
    const e = complet ? enquete : publique;
    const nom = `enquete-${complet ? "administration-" : ""}${new Date().toISOString().slice(0, 10)}.${format}`;
    telecharger(nom, format === "md" ? "text/markdown" : "application/json", format === "md" ? enMarkdown(e, complet) : enJson(e, complet));
    setMessage(!complet && laissees ? `Export public : ${pluriel(laissees, "objet non public laissé", "objets non publics laissés")} de côté.` : null);
  };
  const importer = async (f: File | undefined) => {
    if (!f) return;
    const lue = lireEnquete(await f.text());
    if (!lue) return setMessage("Ce fichier n'est pas un fil d'enquête exporté.");
    remplacer(lue);
    setMessage(`Fil rechargé : ${pluriel(lue.etapes.length, "étape")}. Les données, elles, sont relues dans la base.`);
  };

  return (
    <Sheet open={ouvert} onOpenChange={setOuvert}>
      <SheetContent className="w-full sm:max-w-md flex flex-col" data-fil-d-enquete>
        <SheetHeader className="border-b">
          <SheetTitle className="text-lg md:text-lg">Fil d'enquête</SheetTitle>
          <SheetDescription>Les objets ouverts depuis l'explorateur, dans l'ordre. Il reste dans cet onglet ; exportez-le pour le garder.</SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-5 text-sm">
          {etapes.length === 0 ? (
            <p className="text-muted-foreground">Aucune étape. « Ouvrir » un objet depuis l'explorateur en ajoute une.</p>
          ) : (
            <ol className="space-y-3">
              {etapes.map((e, i) => (
                <li key={`${i}:${e.heure}`} className="border-l-2 pl-3 space-y-1" data-etape={`${e.type}:${e.id}`}>
                  <p>
                    <bdi dir="auto" className="font-medium">{e.nom}</bdi> <span className="text-xs text-muted-foreground">({libelleDUnObjet(e.type)})</span>
                    {e.prive && <span className="text-xs text-muted-foreground"> · non public</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {heureLisible(e.heure)}
                    {e.sigles.length > 0 && ` · sigles ${e.sigles.join(", ")}`}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Link href={e.adresse} className="text-xs text-primary hover:underline" onClick={() => setOuvert(false)} data-revenir={i}>
                      revenir à cette étape
                    </Link>
                    {i < etapes.length - 1 && (
                      <Link href={e.adresse} className="text-xs text-primary hover:underline" onClick={() => (changerLEnquete(x => couperApres(x, i)), setOuvert(false))} data-repartir={i}>
                        repartir d'ici
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
          <section className="space-y-2" aria-label="Épingles">
            <h3 className="text-base md:text-base font-semibold">Épingles</h3>
            {epingles.length === 0 ? (
              <p className="text-muted-foreground">Aucun objet gardé de côté.</p>
            ) : (
              <ul className="space-y-1">
                {epingles.map(e => (
                  <li key={`${e.type}:${e.id}`} className="flex flex-wrap items-center gap-2" data-epingle={`${e.type}:${e.id}`}>
                    <Link href={e.adresse} className="text-primary hover:underline" onClick={() => setOuvert(false)}>
                      {e.nom}
                    </Link>
                    <span className="text-xs text-muted-foreground">({libelleDUnObjet(e.type)})</span>
                    <Button type="button" size="sm" variant="ghost" className="h-7 ml-auto" aria-label={`Retirer l'épingle ${e.nom}`} onClick={() => remplacer({ ...enquete, epingles: epingles.filter(x => x !== e) })}>
                      <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {epingles.length > 1 && <ComparerDeuxEpingles epingles={epingles} fermer={() => setOuvert(false)} />}
          </section>
          <div className="flex flex-wrap gap-2 border-t pt-3">
            <Button type="button" size="sm" variant="outline" disabled={vide} onClick={() => exporter("md")} data-exporter-le-fil="md">
              <Download className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> Markdown
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={vide} onClick={() => exporter("json")} data-exporter-le-fil="json">
              <Download className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> JSON
            </Button>
            {laissees > 0 && (
              <Button type="button" size="sm" variant="ghost" onClick={() => exporter("json", true)} data-exporter-le-fil="complet">
                <Download className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> Export complet (administration)
              </Button>
            )}
            <Button type="button" size="sm" variant="outline" onClick={() => fichier.current?.click()}>
              <Upload className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> Importer
            </Button>
            <input
              ref={fichier}
              type="file"
              accept="application/json,.json"
              className="hidden"
              aria-label="Importer un fil d'enquête"
              onChange={e => {
                void importer(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Button type="button" size="sm" variant="ghost" disabled={vide} onClick={() => (remplacer(enqueteVide()), setMessage("Fil et épingles effacés."))} data-effacer-le-fil>
              <Trash2 className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> Effacer
            </Button>
          </div>
          {message && <p role="status">{message}</p>}
        </div>
      </SheetContent>
    </Sheet>
  );
}
