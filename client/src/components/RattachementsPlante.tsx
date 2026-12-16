/**
 * Lot N2 : ce à quoi une plante est rattachée, et ce qui lui est rattaché
 * (table plante_rattachements, posée par le nettoyage). Quelques lignes de
 * texte sous l'en-tête de la fiche, sans changer le dessin de la page :
 * « Variété de X » ou « Matière tirée de X », le lien vers la composition
 * rapportée pour l'espèce (LOTUS) sans la recopier, et, sur une espèce, ses
 * variétés et ses matières. Chaque matière garde sa propre composition.
 */
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";

type Fiche = { id: number; name: string };

function ListeDeFiches({ titre, fiches, total }: { titre: string; fiches: Fiche[]; total: number }) {
  if (!total) return null;
  return (
    <p className="text-sm text-muted-foreground">
      {titre} ({total}) :{" "}
      {fiches.map((f, i) => (
        <span key={f.id}>
          {i > 0 && ", "}
          <Link href={`/plantes/${f.id}`} className="text-foreground underline-offset-2 hover:underline">
            {f.name}
          </Link>
        </span>
      ))}
      {total > fiches.length && ` … et ${total - fiches.length} autres`}
    </p>
  );
}

export function RattachementsPlante({ plantId }: { plantId: number }) {
  const { data } = trpc.plants.rattachements.useQuery({ plantId }, { enabled: plantId > 0, staleTime: 5 * 60_000 });
  if (!data) return null;
  const { parent, espece, varietes, matieres } = data;
  if (!parent && !varietes.total && !matieres.total) return null;
  return (
    <div className="mt-1 space-y-0.5" data-testid="rattachements-plante">
      {parent && (
        <p className="text-sm text-muted-foreground">
          {parent.type === "variete_de" ? "Variété de " : "Matière tirée de "}
          <Link href={`/plantes/${parent.id}`} className="font-medium text-foreground underline-offset-2 hover:underline">
            {parent.name}
          </Link>
          {espece && espece.id !== parent.id && (
            <>
              {" "}(espèce :{" "}
              <Link href={`/plantes/${espece.id}`} className="text-foreground underline-offset-2 hover:underline">
                {espece.name}
              </Link>
              )
            </>
          )}
        </p>
      )}
      {espece && espece.couplesLotus > 0 && (
        <p className="text-sm">
          <Link href={`/plantes/${espece.id}`} className="text-primary underline-offset-2 hover:underline">
            Composition rapportée pour l'espèce (LOTUS)
          </Link>
          <span className="text-muted-foreground"> — {espece.couplesLotus} molécules, sur la fiche de {espece.name}</span>
        </p>
      )}
      <ListeDeFiches titre="Variétés" fiches={varietes.lignes} total={varietes.total} />
      <ListeDeFiches titre="Matières premières tirées de cette plante" fiches={matieres.lignes} total={matieres.total} />
    </div>
  );
}
