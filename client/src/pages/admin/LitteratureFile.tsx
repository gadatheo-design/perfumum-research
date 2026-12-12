/**
 * Administration — file quotidienne des méthodes B, C et E (lot L3, étape 3).
 *
 * La file passe les entités une à une, comme « Enregistrer les candidats » du pilote, dans un
 * budget OpenAlex plafonné par jour (0,50 $ par défaut). L'ordre : les entités les plus
 * consultées d'abord, ou une liste donnée par Ted (en tête de file). Le passage automatique,
 * toutes les heures, ne tourne que si LITTERATURE_FILE_AUTO=1 sur le serveur ; sinon, on lance
 * un passage ici.
 */
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { trpc } from "@/lib/trpc";
import { ListOrdered, Loader2, Play } from "lucide-react";
import { useState } from "react";
import { EnTeteLitterature, Erreur, JournalDuLot, TITRE_METHODE, dateHeure, usd } from "./litterature/commun";

/** Coût moyen d'un passage d'entité, mesuré sur les réponses enregistrées (0,003 à 0,005 $). */
const COUT_MOYEN_PAR_ENTITE_USD = 0.004;

type Entite = { type: "plante" | "molecule" | "axe"; id: number };

/** « plante 12 », « molecule:30002 », « axe 4 » : une entité par ligne. */
export function lireListe(texte: string): { entites: Entite[]; illisibles: string[] } {
  const entites: Entite[] = [];
  const illisibles: string[] = [];
  for (const brute of texte.split(/\r?\n/)) {
    const ligne = brute.trim();
    if (!ligne) continue;
    const m = /^(plante|molecule|molécule|axe)\s*[:\s]\s*(\d+)$/i.exec(ligne);
    if (!m) {
      illisibles.push(ligne);
      continue;
    }
    const type = m[1].toLowerCase().replace("molécule", "molecule") as Entite["type"];
    entites.push({ type, id: Number(m[2]) });
  }
  return { entites, illisibles };
}

export default function LitteratureFile() {
  const utils = trpc.useUtils();
  const etat = trpc.litterature.file.etat.useQuery(undefined, { refetchInterval: 10_000, retry: false });
  const reglages = trpc.litterature.reglages.lire.useQuery(undefined, { retry: false });
  const rafraichir = () => {
    utils.litterature.file.etat.invalidate();
    utils.litterature.reglages.lire.invalidate();
  };
  const remplir = trpc.litterature.file.remplir.useMutation({ onSuccess: rafraichir });
  const lancer = trpc.litterature.file.lancer.useMutation({ onSuccess: rafraichir });
  const budget = trpc.litterature.reglages.budget.useMutation({ onSuccess: rafraichir });
  const [budgetSaisi, setBudgetSaisi] = useState("");
  const [liste, setListe] = useState("");
  const [journalDe, setJournalDe] = useState<number | null>(null);
  const e = etat.data;
  const lue = lireListe(liste);
  const enAttente = e?.comptes["en attente"] ?? 0;

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="container max-w-6xl space-y-6">
        <EnTeteLitterature titre="File quotidienne des liens de littérature">
          <p>
            Les méthodes B (OpenAlex, phrases exactes), C (annotations Europe PMC) et E (recherche sémantique, sur un axe) passent les entités une à une,
            dans un budget OpenAlex plafonné par jour. Ce qu'elles posent suit les décisions de Ted (12.12) : liens automatiques étiquetés, et propositions
            pour les autres entités nommées.
          </p>
        </EnTeteLitterature>
        <Erreur erreur={etat.error} />

        {e && (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">État</CardTitle>
              <CardDescription>
                Passage automatique : {e.automatique ? "toutes les heures (LITTERATURE_FILE_AUTO=1)" : "arrêté (LITTERATURE_FILE_AUTO n'est pas défini)"}.
                {e.enCours && " Un passage tourne en ce moment."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-md border p-2 text-sm">
                  <div className="text-muted-foreground">En attente</div>
                  <div className="text-lg font-semibold">{enAttente}</div>
                </div>
                <div className="rounded-md border p-2 text-sm">
                  <div className="text-muted-foreground">Faites / en échec</div>
                  <div className="text-lg font-semibold">
                    {e.comptes.fait ?? 0} / {e.comptes["échec"] ?? 0}
                  </div>
                </div>
                <div className="rounded-md border p-2 text-sm">
                  <div className="text-muted-foreground">Dépensé aujourd'hui (UTC)</div>
                  <div className="text-lg font-semibold">
                    {usd(e.depenseDuJourUsd)} sur {usd(e.budgetJourUsd)}
                  </div>
                </div>
                <div className="rounded-md border p-2 text-sm">
                  <div className="text-muted-foreground">Reste de la file (estimation)</div>
                  <div className="text-lg font-semibold">
                    ≈ {usd(enAttente * COUT_MOYEN_PAR_ENTITE_USD)}
                    {e.budgetJourUsd > 0 && ` · ${Math.ceil((enAttente * COUT_MOYEN_PAR_ENTITE_USD) / e.budgetJourUsd)} jour(s)`}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <Button onClick={() => lancer.mutate()} disabled={lancer.isPending || e.enCours}>
                  {lancer.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : <Play className="h-4 w-4 mr-2" aria-hidden />}
                  Lancer un passage maintenant
                </Button>
                <div className="space-y-1">
                  <Label htmlFor="budget-jour">Budget du jour ($)</Label>
                  <Input id="budget-jour" className="w-32" inputMode="decimal" placeholder={String(e.budgetJourUsd)} value={budgetSaisi} onChange={ev => setBudgetSaisi(ev.target.value)} />
                </div>
                <Button
                  variant="outline"
                  disabled={budget.isPending || !budgetSaisi.trim() || !Number.isFinite(Number(budgetSaisi.replace(",", ".")))}
                  onClick={() => budget.mutate({ valeurUsd: Number(budgetSaisi.replace(",", ".")) }, { onSuccess: () => setBudgetSaisi("") })}
                >
                  Changer le budget
                </Button>
              </div>
              <Erreur erreur={lancer.error ?? budget.error} />
              {reglages.data && (
                <p className="text-sm text-muted-foreground">
                  Modes :{" "}
                  {(["A", "B", "C", "E"] as const).map(m => (
                    <span key={m} className="mr-3">
                      {TITRE_METHODE[m]} <Badge variant="outline">{reglages.data!.modes[m]}</Badge>
                    </span>
                  ))}
                  (se changent depuis le contrôle par échantillon).
                </p>
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Remplir la file</CardTitle>
            <CardDescription>
              « Les plus consultées » ajoute en fin de file les entités absentes, dans l'ordre de leurs consultations (seules les fiches molécule sont
              comptées par le site ; les autres suivent par ordre d'identifiant). Une liste passe en tête, dans son ordre.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => remplir.mutate({ origine: "consultations" })} disabled={remplir.isPending}>
                <ListOrdered className="h-4 w-4 mr-2" aria-hidden /> Ajouter les plus consultées
              </Button>
            </div>
            <div className="space-y-1">
              <Label htmlFor="liste-ted">Une liste (une entité par ligne : « plante 12 », « molecule 30002 », « axe 4 »)</Label>
              <Textarea id="liste-ted" rows={5} value={liste} onChange={ev => setListe(ev.target.value)} />
              {lue.illisibles.length > 0 && <p className="text-sm text-amber-700">Lignes illisibles : {lue.illisibles.join(" ; ")}</p>}
            </div>
            <Button onClick={() => remplir.mutate({ origine: "liste", entites: lue.entites })} disabled={remplir.isPending || lue.entites.length === 0}>
              Mettre la liste en tête ({lue.entites.length})
            </Button>
            <Erreur erreur={remplir.error} />
            {remplir.data && (
              <p className="text-sm">
                {remplir.data.ajoutees} ajoutée(s), {remplir.data.deplacees} déplacée(s).
              </p>
            )}
          </CardContent>
        </Card>

        {e && (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Prochaines</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Rang</TableHead>
                      <TableHead>Entité</TableHead>
                      <TableHead>Origine</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {e.prochaines.map(p => (
                      <TableRow key={p.id}>
                        <TableCell>{p.rang}</TableCell>
                        <TableCell>
                          {p.nom} <span className="text-xs text-muted-foreground">({p.type} {p.entiteId})</span>
                        </TableCell>
                        <TableCell className="text-xs">
                          {p.origine}
                          {p.note && ` · ${p.note}`}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Dernières passées</CardTitle>
              </CardHeader>
              <CardContent className="overflow-x-auto space-y-3">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Entité</TableHead>
                      <TableHead>État</TableHead>
                      <TableHead>Coût</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {e.dernieres.map(d => (
                      <TableRow key={d.id}>
                        <TableCell>
                          {d.nom}
                          <span className="block text-xs text-muted-foreground">{dateHeure(d.traiteLe)}</span>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{d.etat}</Badge>
                          {d.note && <span className="block text-xs text-muted-foreground">{d.note}</span>}
                        </TableCell>
                        <TableCell className="text-xs">{usd(d.coutUsd)}</TableCell>
                        <TableCell>
                          {d.lotId && (
                            <Button size="sm" variant="outline" onClick={() => setJournalDe(d.lotId)}>
                              Journal
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {journalDe !== null && <JournalDuLot key={journalDe} lotId={journalDe} />}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
