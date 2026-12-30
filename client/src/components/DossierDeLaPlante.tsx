/**
 * Lot X1, parcours 2 : le rendu « dossier » d'une fiche plante. La même lecture que la liste et le
 * graphe, rangée par niveau (shared/dossier.ts) ; chaque ligne est celle de la liste, avec ses commandes.
 */
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { pluriel } from "@/components/DessinSvg";
import { LesNoms, type ActionsDesNoms } from "@/components/LesNoms";
import type { GroupeDeRelationsLu, MarqueLue, SpecRelations } from "@shared/dessin";
import { rangerLeDossier, type GroupeDuDossier } from "@shared/dossier";
import { niveauDUnePlante } from "@shared/objets";

const PREMIERES = 12;

interface Proprietes {
  spec: SpecRelations;
  groupes: GroupeDeRelationsLu[];
  ligne: (m: MarqueLue) => React.ReactNode;
  chargerLaSuite: (cle: string, offset: number) => Promise<void>;
  noms: ActionsDesNoms;
  admin: boolean;
  versLaListe: () => void;
}

const compte = (n: number, auMoins: boolean) => `${auMoins ? "au moins " : ""}${n}`;

export function DossierDeLaPlante({ spec, groupes, ligne, chargerLaSuite, noms, admin, versLaListe }: Proprietes) {
  const d = rangerLeDossier(groupes);
  const { centre } = spec;
  return (
    <div className="space-y-6" data-dossier={centre.id}>
      <section className="space-y-1" data-niveau="fiche">
        <Titre>La fiche</Titre>
        <p className="text-sm">
          <bdi dir="auto" className="font-medium">{centre.nom}</bdi>
          {centre.nomLatin && (
            <>
              {" "}
              · <bdi dir="auto" className="italic">{centre.nomLatin}</bdi>
            </>
          )}{" "}
          · nature : <span data-nature>{centre.nature}</span> <span className="text-xs text-muted-foreground">({niveauDUnePlante(centre.nature)}, fiche plante {centre.id})</span>
        </p>
      </section>
      {d.niveaux.map(n => {
        // Le rattachement n'a qu'un sens à la fois : les groupes vides se disent en une phrase.
        const pleins = n.groupes.filter(g => g.total > 0);
        return (
          <section key={n.cle} className="space-y-2" data-niveau={n.cle}>
            <Titre>{n.titre}</Titre>
            {!n.groupes.length ? (
              <p className="text-sm text-muted-foreground">Hors de la sélection.</p>
            ) : !pleins.length ? (
              <p className="text-sm text-muted-foreground" data-absence>
                {n.cle === "taxon" ? "aucun rattachement" : n.groupes[0].absence}
              </p>
            ) : (
              pleins.map(g => <Groupe key={g.cle} g={g} ligne={ligne} chargerLaSuite={chargerLaSuite} />)
            )}
            {n.cle === "énoncés" && admin && <p className="text-xs text-muted-foreground">Le dossier ne montre et ne compte que les énoncés publics.</p>}
          </section>
        );
      })}
      <section className="space-y-2" data-niveau="noms">
        <Titre>
          Les noms{d.noms && <Total>{pluriel(d.noms.groupe.liste?.total ?? 0, "forme relevée", "formes relevées")}</Total>}
        </Titre>
        {d.noms ? <LesNoms formes={d.noms.groupe.formes ?? []} total={d.noms.groupe.liste?.total ?? 0} mots={d.noms.groupe.mots} jeuLocal={spec.jeuLocal} {...noms} /> : <p className="text-sm text-muted-foreground">Hors de la sélection.</p>}
      </section>
      {d.equivalentes && (
        <section className="space-y-2" data-niveau="équivalentes">
          <Titre>Fiches peut-être équivalentes (calculé, non établi)</Titre>
          {d.equivalentes.total ? <Groupe g={d.equivalentes} ligne={ligne} chargerLaSuite={chargerLaSuite} /> : <p className="text-sm text-muted-foreground">{d.equivalentes.absence}</p>}
        </section>
      )}
      {d.ailleurs.length > 0 && (
        <p className="text-xs text-muted-foreground" data-ailleurs>
          Cette fiche a aussi : {d.ailleurs.map(a => `${a.libelle.toLowerCase()} (${a.total})`).join(", ")}.{" "}
          <button type="button" className="text-primary hover:underline" onClick={versLaListe}>
            La liste les montre
          </button>
          .
        </p>
      )}
    </div>
  );
}

const Titre = ({ children }: { children: React.ReactNode }) => <h3 className="text-base md:text-base font-semibold border-b pb-1">{children}</h3>;
const Total = ({ children }: { children: React.ReactNode }) => <span className="font-normal text-sm text-muted-foreground"> ({children})</span>;

function Groupe({ g, ligne, chargerLaSuite }: { g: GroupeDuDossier } & Pick<Proprietes, "ligne" | "chargerLaSuite">) {
  const [depliees, setDepliees] = useState<ReadonlySet<string>>(() => new Set());
  const [enCours, setEnCours] = useState(false);
  const suite = async () => {
    setEnCours(true);
    try {
      await chargerLaSuite(g.cle, g.nextOffset!);
    } finally {
      setEnCours(false);
    }
  };
  return (
    <div className="space-y-2" data-groupe-du-dossier={g.cle} data-total={g.total}>
      <p className="text-sm font-medium" title={g.regle}>
        {g.libelle}
        <Total>{compte(g.total, g.auMoins)}</Total>
        {g.aussiSurLeTaxon > 0 && (
          <span className="text-xs font-normal text-muted-foreground" data-trace-du-taxon={g.aussiSurLeTaxon}>
            {" "}
            · dont {compte(g.aussiSurLeTaxon, g.nextOffset !== null)} aussi sur le taxon : une trace de lecture, rien n'est additionné entre les deux fiches
          </span>
        )}
      </p>
      {g.sousListes.map(s => {
        const montrees = depliees.has(s.titre) ? s.marques : s.marques.slice(0, PREMIERES);
        return (
          <div key={s.titre} className={s.titre ? "pl-3 border-l space-y-1" : "space-y-1"} data-sous-liste={s.titre} data-total={s.total}>
            {s.titre && (
              <p className="text-sm">
                <bdi dir="auto">{s.titre}</bdi> <span className="text-xs text-muted-foreground">({compte(s.total, s.auMoins)})</span>
              </p>
            )}
            <ul className="divide-y text-sm">{montrees.map(ligne)}</ul>
            {montrees.length < s.marques.length && (
              <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => setDepliees(d => new Set([...d, s.titre]))}>
                Afficher les {pluriel(s.marques.length - montrees.length, "autre")}
              </Button>
            )}
          </div>
        );
      })}
      {g.nextOffset !== null && (
        <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={suite} disabled={enCours} data-suite={g.cle}>
          {enCours && <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" aria-hidden="true" />} Charger la suite ({g.nextOffset} lues sur {g.total})
        </Button>
      )}
    </div>
  );
}
