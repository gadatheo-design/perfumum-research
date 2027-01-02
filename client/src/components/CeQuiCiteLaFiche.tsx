import type { CitationsDUneFiche } from "@shared/nomsDesTables";

/**
 * Lot D2a : ce qui désigne une fiche, dans la fenêtre de suppression. Tant que la liste n'est pas vide,
 * le serveur refuse et le bouton de la fenêtre reste inactif. Lot N5a : la file de lecture n'est pas
 * une citation ; elle est dite à part, sous la liste, et part avec la fiche.
 */
export function CeQuiCiteLaFiche({ nom, citations, erreur }: { nom: "molécule" | "plante"; citations: CitationsDUneFiche | undefined; erreur?: string }) {
  if (erreur) return <p className="text-sm text-destructive">La liste de ce qui cite cette {nom} n'a pas pu être lue : {erreur}</p>;
  if (!citations) return <p className="text-sm text-muted-foreground">Recherche de ce qui cite cette {nom}…</p>;
  const { total } = citations;
  return (
    <>
      {total > 0 ? (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-left text-sm text-destructive" data-citations={total}>
          <p className="font-medium">
            {total > 1 ? `${total.toLocaleString("fr-FR")} lignes désignent` : "1 ligne désigne"} encore cette {nom} : elle ne peut pas être supprimée.
          </p>
          <ul className="mt-2 max-h-60 list-disc space-y-0.5 overflow-y-auto pl-5">
            {citations.citations.map(c => (
              <li key={c.table}>
                {c.nom} : {c.lignes.toLocaleString("fr-FR")}
              </li>
            ))}
          </ul>
          <p className="mt-2">Une fiche citée se fusionne ou se retire par les scripts de nettoyage (deploy/nettoyage).</p>
        </div>
      ) : (
        <p className="text-sm" data-citations={0}>
          Rien ne cite cette {nom}. La fiche sera copiée dans l'archive, puis retirée.
        </p>
      )}
      {citations.file > 0 && (
        <p className="text-xs text-muted-foreground" data-file={citations.file}>
          File de lecture : {citations.file > 1 ? `${citations.file.toLocaleString("fr-FR")} lignes, retirées` : "1 ligne, retirée"} avec la fiche.
        </p>
      )}
      {citations.journaux.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Journaux, qui gardent leur trace : {citations.journaux.map(j => `${j.nom} (${j.lignes.toLocaleString("fr-FR")})`).join(", ")}.
        </p>
      )}
    </>
  );
}
