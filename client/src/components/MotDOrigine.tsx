/**
 * Lot M1 : un mot dans son écriture. La langue, l'écriture et le sens de lecture portent sur le mot
 * seul, isolé de la phrase qui l'entoure ; la page ne change jamais de sens. Les polices sont celles
 * du système : rien n'est téléchargé.
 */
import type { ReactNode } from "react";
import { Link } from "wouter";
import { cn } from "@/lib/utils";
import type { LicenceDesMots, MotCourt } from "@shared/lexique";

const CHINOIS_TRADITIONNEL = '"Songti TC", "PMingLiU", "Noto Serif CJK TC", "Noto Serif TC", "Noto Sans CJK TC", serif';
const POLICES: Readonly<Record<string, string>> = {
  Hant: CHINOIS_TRADITIONNEL,
  Hans: '"Songti SC", "SimSun", "Noto Serif CJK SC", "Noto Serif SC", "Noto Sans CJK SC", serif',
  Jpan: '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif CJK JP", "Noto Serif JP", "Noto Sans CJK JP", serif',
  Kore: '"AppleMyungjo", "Batang", "Noto Serif CJK KR", "Noto Serif KR", "Noto Sans CJK KR", serif',
  Arab: '"Geeza Pro", "Noto Naskh Arabic", "Traditional Arabic", "Segoe UI", serif',
  Deva: '"Kohinoor Devanagari", "Noto Serif Devanagari", "Nirmala UI", "Noto Sans Devanagari", serif',
  Cyrl: 'system-ui, "Segoe UI", Roboto, "Noto Sans", "DejaVu Sans", sans-serif',
  Armn: '"Mshtakan", "Segoe UI", "Noto Sans Armenian", "Sylfaen", sans-serif',
};
/** L'écriture d'un passage, dont le corpus ne donne que la langue. */
const ECRITURE_DE_LA_LANGUE: Readonly<Record<string, string>> = { lzh: "Hant", kk: "Cyrl", ko: "Kore" };

export function Graphie({ texte, langue, ecriture = ECRITURE_DE_LA_LANGUE[langue], className }: { texte: string; langue: string; ecriture?: string; className?: string }) {
  return (
    <span
      lang={ecriture ? `${langue}-${ecriture}` : langue}
      dir={ecriture === "Arab" ? "rtl" : "ltr"}
      className={cn("[unicode-bidi:isolate]", className)}
      style={ecriture && POLICES[ecriture] ? { fontFamily: POLICES[ecriture] } : undefined}
      data-graphie
    >
      {texte}
    </span>
  );
}

/** Une définition du Dictionnaire révisé du mandarin, telle quelle. */
export const DefinitionDOrigine = ({ texte }: { texte: string }) => <Graphie texte={texte} langue="zh" ecriture="Hant" />;

/** Le mot, puis sa translittération et sa langue ; il mène à sa fiche. `surOuverture` : ce que fait un clic simple à la place (le fil d'enquête). */
export function LienDuMot({ mot, children, href = `/mots/${mot.cle}`, surOuverture }: { mot: MotCourt; children?: ReactNode; href?: string; surOuverture?: () => void }) {
  const clic = (e: React.MouseEvent) => {
    if (!surOuverture || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    surOuverture();
  };
  return (
    <span data-mot={mot.cle}>
      <Link href={href} onClick={clic} className="text-primary underline underline-offset-4 decoration-primary/40 hover:decoration-primary">
        <Graphie texte={mot.forme} langue={mot.langue.code} ecriture={mot.ecriture} className="text-lg" />
      </Link>{" "}
      <span className="text-sm text-muted-foreground">
        {mot.translitteration && <>{mot.translitteration} · </>}
        {mot.langue.nom}
      </span>
      {children}
    </span>
  );
}

/** La licence des textes de PERFUMUM, au pied des deux pages ; chaque source garde la sienne. */
export function LicenceDuCorpus({ licence, children }: { licence: LicenceDesMots; children?: ReactNode }) {
  return (
    <footer className="space-y-1 border-t pt-4 text-sm text-muted-foreground break-words" data-licence>
      <p>
        Textes de {licence.auteur} sous licence{" "}
        <a href={licence.url} target="_blank" rel="noopener noreferrer license" className="underline underline-offset-2">
          {licence.nom}
        </a>
        . Ce qui est cité garde la licence de sa source.
      </p>
      {children}
    </footer>
  );
}
