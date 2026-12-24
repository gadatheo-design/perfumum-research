/**
 * Lot N4b, 2.4 : la section « Liens et provenance » des fiches plante, molécule et recette.
 *
 * Elle lit relations.voisins (la vue relations) : les liens de la fiche, groupés par relation,
 * chacun avec son sigle de provenance, son statut et le nombre de preuves, puis la légende des
 * sigles montrés. Sobre : pas de graphe, pas de nouvelle mise en page. Un lien P (proposé, montré
 * à l'administration seulement) n'est jamais présenté comme établi (SigleProvenance). Les liens
 * calculés (D) ne sont pas dans la vue : la page qui les calcule les marque à part.
 *
 * Lot R1 : chaque ligne porte un bouton « pourquoi ? », qui ouvre le volet des lignes de ce lien
 * (PourquoiCeLien) ; la section se montre aussi sur la page d'un article (type « article »).
 */
import { useState } from "react";
import { Link } from "wouter";
import { Loader2, Network } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LegendeProvenance, SigleProvenance } from "@/components/SigleProvenance";
import { BoutonCarteEnonce } from "@/components/CarteEnonce";
import { BoutonPourquoi } from "@/components/PourquoiCeLien";
import type { GroupeDeVoisins, LienVoisin, TypeDObjet } from "@shared/relations";

const SUITE = 50;

function LigneDeLien({ fiche, groupe, lien }: { fiche: { type: TypeDObjet; id: number }; groupe: string; lien: LienVoisin }) {
  const nom = lien.nom ?? `${lien.type} ${lien.id}`;
  return (
    <li className="flex flex-wrap items-center gap-2 text-sm" data-lien={`${lien.type}:${lien.id}`}>
      <SigleProvenance provenance={lien.sigle} avecStatut />
      {lien.type === "énoncé" ? (
        // Un énoncé ouvre sa carte : publique pour un visiteur (lot S1), complète pour l'administration.
        <BoutonCarteEnonce id={lien.id}>{nom}</BoutonCarteEnonce>
      ) : lien.adresse ? (
        <Link href={lien.adresse} className="text-primary hover:underline">
          {nom}
        </Link>
      ) : (
        <span>{nom}</span>
      )}
      {lien.preuves > 0 && (
        <span className="text-xs text-muted-foreground">
          {lien.preuves} preuve{lien.preuves > 1 ? "s" : ""} (article{lien.preuves > 1 ? "s" : ""})
        </span>
      )}
      <BoutonPourquoi a={fiche} b={{ type: lien.type, id: lien.id }} groupe={groupe} objet={nom} />
    </li>
  );
}

function Groupe({ type, id, groupe }: { type: TypeDObjet; id: number; groupe: GroupeDeVoisins }) {
  const utils = trpc.useUtils();
  const [suite, setSuite] = useState<LienVoisin[]>([]);
  const [prochain, setProchain] = useState<number | null>(groupe.nextOffset);
  const [enCours, setEnCours] = useState(false);
  const charger = async () => {
    if (prochain === null) return;
    setEnCours(true);
    try {
      const r = await utils.relations.voisins.fetch({ type, id, groupe: groupe.cle, offset: prochain, limit: SUITE });
      const g = r.groupes[0];
      setSuite(s => [...s, ...(g?.liens ?? [])]);
      setProchain(g?.nextOffset ?? null);
    } finally {
      setEnCours(false);
    }
  };
  const liens = [...groupe.liens, ...suite];
  return (
    <section className="space-y-2" data-groupe={groupe.cle}>
      <h3 className="text-sm font-semibold">
        {groupe.libelle} <span className="font-normal text-muted-foreground">({groupe.total})</span>
      </h3>
      <ul className="space-y-1.5">
        {liens.map(l => (
          <LigneDeLien key={`${l.type}:${l.id}`} fiche={{ type, id }} groupe={groupe.libelle} lien={l} />
        ))}
      </ul>
      {prochain !== null && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {liens.length} affichés sur {groupe.total}
          </span>
          <Button variant="outline" size="sm" onClick={charger} disabled={enCours}>
            {enCours && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
            Afficher la suite
          </Button>
        </div>
      )}
    </section>
  );
}

export function LiensEtProvenance({ type, id }: { type: TypeDObjet; id: number }) {
  const { data, isLoading, error } = trpc.relations.voisins.useQuery({ type, id }, { enabled: id > 0, staleTime: 5 * 60_000, retry: false });
  // Sans la vue (migration du lot N4 pas jouée) ou en erreur : rien, la fiche reste lisible.
  if (error || (data && !data.vue)) return null;
  return (
    <Card className="mt-8" data-section="liens-et-provenance">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Network className="h-5 w-5" />
          Liens et provenance
        </CardTitle>
        <CardDescription>
          Les liens enregistrés de cette fiche, chacun avec d'où il vient. Un lien proposé ou calculé n'est pas établi.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {isLoading && <p className="text-sm text-muted-foreground">Chargement…</p>}
        {data && data.groupes.length === 0 && <p className="text-sm text-muted-foreground">Aucun lien enregistré.</p>}
        {data?.groupes.map(g => (
          <Groupe key={g.cle} type={type} id={id} groupe={g} />
        ))}
        {data && data.sigles.length > 0 && (
          <div className="border-t pt-3">
            <p className="text-xs font-medium mb-1.5">Légende</p>
            <LegendeProvenance sigles={data.sigles} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
