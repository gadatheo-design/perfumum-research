/**
 * Lot X1 : le bandeau du site d'essai (`SITE_LECTURE_SEULE=1`). Le serveur pose une balise dans la page
 * (server/_core/lectureSeule.ts) : aucun appel de plus, et rien ne s'affiche sans elle.
 */
export function BandeauLectureSeule() {
  const texte = document.querySelector<HTMLMetaElement>('meta[name="perfumum-lecture-seule"]')?.content;
  if (!texte) return null;
  return (
    <p role="note" className="bg-primary text-primary-foreground text-center text-sm px-4 py-1.5" data-bandeau-lecture-seule>
      {texte}
    </p>
  );
}
