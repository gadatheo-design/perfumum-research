/**
 * Lot X1, parcours 2 : les noms d'un objet, une ligne par forme relevée, et le bloc à part du jeu local
 * privé. Une graphie s'affiche telle que stockée, dans le sens de son écriture (`dir="auto"`).
 */
import { useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { LienDuMot } from "@/components/MotDOrigine";
import { SigleProvenance } from "@/components/SigleProvenance";
import { LANGUE_NON_RENSEIGNEE, RECHERCHE_MAX, REGLE_DE_L_ECRITURE, TITRE_DU_JEU_LOCAL, direLesEcritures, ecrituresDe, estCherchable, type Forme, type FormePrivee, type ObjetNomme } from "@shared/formes";
import { direLaVoieDesMots, type MotCourt, type MotsDUneVoie } from "@shared/lexique";
import { adresseDUnObjet, libelleDUnObjet } from "@shared/objets";

const PREMIERES = 40;

export function Graphie({ children, className = "" }: { children: string; className?: string }) {
  return (
    <bdi dir="auto" className={`whitespace-pre-wrap break-words ${className}`} data-graphie>
      {children}
    </bdi>
  );
}

export interface ActionsDesNoms {
  /** Ouvre le passage : la carte de l'énoncé, ou la fiche. Null : c'est la page où l'on est. */
  voirLePassage: (o: ObjetNomme, retour: HTMLElement) => void;
  surCettePage: (o: ObjetNomme) => boolean;
  chercher: (graphie: string) => void;
  /** La fiche d'un mot du corpus : une étape du fil. */
  ouvrirLeMot: (mot: MotCourt) => void;
  adresseDuMot: (cle: string) => string;
}

/**
 * Parcours 3 : les mots du corpus, avant les formes de la base et jamais comptés avec elles. Une ligne par
 * voie ; celle qui ne passe pas par la fiche elle-même dit par où elle passe.
 */
function LesMots({ voies, chercher, ouvrirLeMot, adresseDuMot }: { voies: MotsDUneVoie[] } & Pick<ActionsDesNoms, "chercher" | "ouvrirLeMot" | "adresseDuMot">) {
  if (!voies.length) return null;
  return (
    <div className="space-y-2 text-sm" data-mots-des-noms>
      {voies.map(v => (
        <details key={v.voie} open data-voie-des-mots={v.voie}>
          <summary className="cursor-pointer font-medium">{direLaVoieDesMots(v)}</summary>
          {v.parts.map(p => (
            <ul key={p.par.id} className="divide-y pl-3" data-mots-de={`${p.par.type}:${p.par.id}`} aria-label={p.par.nom}>
              {p.mots.map(m => (
                <li key={m.cle} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1">
                  <div className="min-w-0 flex-1 basis-60 break-words">
                    <LienDuMot mot={m} href={adresseDuMot(m.cle)} surOuverture={() => ouvrirLeMot(m)}>
                      <span className="block text-xs text-muted-foreground">
                        écriture : {direLesEcritures(ecrituresDe(m.forme))} · source : {m.sources.join(", ")} · {m.relecture}
                        {m.designeAussi.length > 0 && <strong data-designe-aussi> · désigne aussi {m.designeAussi.join(", ")}</strong>}
                      </span>
                    </LienDuMot>
                  </div>
                  <Button type="button" size="sm" variant="ghost" className="ml-auto h-7 text-xs" aria-label={`Chercher cette graphie : ${m.forme}`} data-chercher-ce-mot={m.cle} onClick={() => chercher(m.forme)}>
                    chercher cette graphie
                  </Button>
                </li>
              ))}
            </ul>
          ))}
        </details>
      ))}
    </div>
  );
}

export function LesNoms({ formes, total, mots = [], jeuLocal, voirLePassage, surCettePage, chercher, ouvrirLeMot, adresseDuMot }: { formes: Forme[]; total: number; mots?: MotsDUneVoie[]; jeuLocal?: FormePrivee[] } & ActionsDesNoms) {
  const [toutes, setToutes] = useState(false);
  const montrees = toutes ? formes : formes.slice(0, PREMIERES);
  return (
    <div className="space-y-2" data-les-noms>
      <LesMots voies={mots} {...{ chercher, ouvrirLeMot, adresseDuMot }} />
      {mots.length > 0 && formes.length > 0 && (
        <p className="text-sm font-medium" data-formes-de-la-base>
          Les formes relevées dans la base : {total}
        </p>
      )}
      {formes.length > 0 && <p className="text-xs text-muted-foreground">{REGLE_DE_L_ECRITURE}</p>}
      <ul className="divide-y text-sm">
        {montrees.map((f, i) => (
          <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1" data-forme={f.graphie} data-colonne={f.source.colonne}>
            <Graphie className="font-medium">{f.graphie}</Graphie>
            <span className="text-xs text-muted-foreground min-w-0">
              écriture détectée : <span data-ecriture>{direLesEcritures(f.ecritures)}</span> · langue : <span data-langue>{f.langue}</span> · source : <span data-source>{f.source.libelle}</span>
              {f.source.objet.type === "énoncé" && ` ${f.source.objet.nom}`} · statut : <span data-statut>{f.statut}</span>
            </span>
            <span className="ml-auto flex flex-wrap gap-1">
              {surCettePage(f.source.objet) ? (
                <span className="text-xs text-muted-foreground self-center">lue sur cette fiche</span>
              ) : (
                <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" aria-label={`Voir le passage : ${f.graphie}`} data-voir-le-passage={`${f.source.objet.type}:${f.source.objet.id}`} onClick={e => voirLePassage(f.source.objet, e.currentTarget)}>
                  voir le passage
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                aria-label={`Chercher cette graphie : ${f.graphie}`}
                title={estCherchable(f.graphie) ? undefined : `Une recherche porte sur ${RECHERCHE_MAX} caractères au plus ; cette forme est plus longue.`}
                disabled={!estCherchable(f.graphie)}
                data-chercher-cette-graphie
                onClick={() => chercher(f.graphie)}
              >
                chercher cette graphie
              </Button>
            </span>
          </li>
        ))}
      </ul>
      {montrees.length < formes.length && (
        <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => setToutes(true)} data-tous-les-noms>
          Afficher la suite ({montrees.length} sur {total})
        </Button>
      )}
      {toutes && formes.length < total && (
        <p className="text-xs text-muted-foreground">
          Les {formes.length} premières formes sur {total}.
        </p>
      )}
      <JeuLocalPrive formes={jeuLocal} />
    </div>
  );
}

/** À part, et jamais compté avec les formes relevées. Sans jeu chargé, ou sans forme : rien. */
export function JeuLocalPrive({ formes }: { formes?: FormePrivee[] }) {
  if (!formes?.length) return null;
  return (
    <section className="rounded-md border border-dashed p-3 space-y-2 text-sm" data-jeu-local-prive>
      <h4 className="text-sm md:text-sm font-semibold">{TITRE_DU_JEU_LOCAL}</h4>
      <p className="text-xs text-muted-foreground">Des formes lues dans un fichier de ce serveur, telles qu'elles y sont écrites. Elles ne sont ni dans la base, ni dans les comptes, ni dans un export.</p>
      <ul className="divide-y">
        {formes.map((f, i) => {
          const { source: s, traduction: t } = f;
          const adresse = f.cible ? adresseDUnObjet(f.cible.type, f.cible.id) : null;
          const cible = f.cible && `${libelleDUnObjet(f.cible.type)} ${f.cible.id}`;
          return (
            <li key={i} className="py-1.5 space-y-0.5" data-forme-privee={f.graphie}>
              <p className="flex flex-wrap items-center gap-2">
                <SigleProvenance provenance="P" />
                <Graphie className="font-medium">{f.graphie}</Graphie>
                {f.translitteration && <Graphie className="italic text-xs">{f.translitteration}</Graphie>}
                <span className="text-xs text-muted-foreground">
                  écriture{f.detectee ? " détectée" : ""} : {f.ecriture} · langue : <span data-langue>{f.langue ?? LANGUE_NON_RENSEIGNEE}</span> · statut : <span data-statut>{f.statut ?? "non renseigné"}</span>
                </span>
              </p>
              <p className="text-xs text-muted-foreground break-words">
                source : {[s?.type, s?.reference, s?.lieu, s?.periode].filter(Boolean).join(", ") || "non renseignée"}
                {f.sens && (
                  <>
                    {" "}
                    · sens : <Graphie>{f.sens}</Graphie>
                  </>
                )}
                {t?.texte && (
                  <>
                    {" "}
                    · traduction : <Graphie>{t.texte}</Graphie> ({[t.auteur ?? "auteur non renseigné", t.statut].filter(Boolean).join(", ")})
                  </>
                )}
                {cible && (
                  <>
                    {" "}
                    · vise :{" "}
                    {adresse ? (
                      <Link href={adresse} className="text-primary hover:underline">
                        {cible}
                      </Link>
                    ) : (
                      cible
                    )}
                  </>
                )}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
