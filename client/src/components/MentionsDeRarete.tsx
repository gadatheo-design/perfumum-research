/**
 * Lot N4d : les mentions de molécules d'une fiche RAR (rarete_molecules), en administration
 * seulement. Ce sont des notes de Ted (provenance N), comme les énoncés : la procédure
 * `sourcesTed.mentionsRarete` est réservée, et ce composant ne l'appelle que pour un
 * administrateur. Une mention montre la molécule reliée (lien vers sa fiche) ou le nom écrit
 * dans la note, « à relier » ; son type et son commentaire.
 */
import { useAuth } from "@/_core/hooks/useAuth";
import { SigleProvenance } from "@/components/SigleProvenance";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";
import { Link } from "wouter";

export function MentionsDeRarete({ rarityId }: { rarityId: string }) {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const mentions = trpc.sourcesTed.mentionsRarete.useQuery({ rarityId }, { enabled: isAdmin && rarityId.length > 0 });
  if (!isAdmin) return null;

  const lignes = mentions.data ?? [];
  const aRelier = lignes.filter(m => m.aRelier).length;
  return (
    <Card className="mb-8" data-section="mentions-de-molecules">
      <CardHeader>
        <CardTitle className="text-lg">Mentions de molécules (notes de Ted)</CardTitle>
        <CardDescription>
          Administration seulement. Importées des notes de Ted (sigle N) ; une molécule sans fiche reliée est « à relier ».
          {lignes.length > 0 ? ` ${lignes.length} mention(s), dont ${aRelier} à relier.` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {mentions.isLoading ? (
          <p className="text-sm text-muted-foreground">Chargement…</p>
        ) : mentions.error ? (
          <p className="text-sm text-destructive">Mentions illisibles : {mentions.error.message}</p>
        ) : lignes.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune mention de molécule pour cette fiche.</p>
        ) : (
          <ul className="space-y-3">
            {lignes.map(m => (
              <li key={m.id} className="border-l-2 border-slate-200 pl-3 text-sm" data-mention={m.cle}>
                <div className="flex flex-wrap items-center gap-2">
                  <SigleProvenance provenance={m.provenance} />
                  {m.moleculeId !== null && m.moleculeNom !== null ? (
                    <Link href={`/molecules/${m.moleculeId}`} className="font-medium text-primary hover:underline">
                      {m.moleculeNom}
                    </Link>
                  ) : (
                    <>
                      <span className="font-medium">{m.moleculeTexte ?? "molécule non nommée"}</span>
                      <Badge variant="secondary">à relier</Badge>
                    </>
                  )}
                  {m.moleculeNom !== null && m.moleculeTexte && m.moleculeTexte !== m.moleculeNom ? (
                    <span className="text-muted-foreground">(écrit « {m.moleculeTexte} »)</span>
                  ) : null}
                  {m.type ? <Badge variant="outline">{m.type}</Badge> : null}
                </div>
                {m.commentaire ? <p className="mt-1 text-slate-700">{m.commentaire}</p> : null}
                {m.aRegarder ? <p className="mt-1 text-muted-foreground">À regarder : {m.aRegarder}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
