/**
 * Pièces communes aux pages des sources de Ted (lot L2, étape 3).
 *
 * Règle 8 : chaque page dit d'où vient une donnée. Un document ou un énoncé
 * venu du paquet est « importé (Notion) » ; un statut changé sur le site est
 * « validé » ; une proposition d'une méthode automatique reste « Candidate ».
 */
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EMPTY_SELECT_VALUE, fromSelectValue, toSelectValue } from "@/lib/selectEmptyValue";
import { Eye, EyeOff } from "lucide-react";

export const STATUT_DOCUMENT_LIBELLE: Record<string, string> = {
  a_classer: "à classer",
  integre: "intégré",
  exclu: "exclu",
};

export const ORIGINE_DOCUMENT_LIBELLE: Record<string, string> = {
  ted: "rédigé par Ted",
  ia: "produit par une IA",
  mixte: "mixte (Ted et IA)",
  inconnue: "inconnue",
};

/** D'où vient un énoncé : méthode → nature de la donnée (règle 8). */
export const METHODE_LIBELLE: Record<string, { libelle: string; nature: string }> = {
  notion: { libelle: "Notion (Ted)", nature: "importé" },
  lotus: { libelle: "LOTUS", nature: "importé" },
  texte: { libelle: "extrait d'un texte", nature: "calculé" },
  ia: { libelle: "IA", nature: "généré (IA)" },
  saisie: { libelle: "saisie", nature: "saisi" },
};

export const STATUT_ENONCE_COULEUR: Record<string, string> = {
  Candidate: "bg-slate-100 text-slate-800 border-slate-300",
  Canonique: "bg-emerald-100 text-emerald-900 border-emerald-300",
  "À vérifier": "bg-amber-100 text-amber-900 border-amber-300",
  Rejetée: "bg-rose-100 text-rose-900 border-rose-300",
};

export function BadgeStatutEnonce({ statut }: { statut: string }) {
  return (
    <Badge variant="outline" className={STATUT_ENONCE_COULEUR[statut] ?? ""}>
      {statut}
    </Badge>
  );
}

export function BadgeProvenanceEnonce({ methode, valide }: { methode: string; valide: boolean }) {
  const m = METHODE_LIBELLE[methode] ?? { libelle: methode, nature: "inconnue" };
  return (
    <span className="inline-flex flex-wrap gap-1">
      <Badge variant="secondary" title={`Méthode : ${m.libelle}`}>
        {m.nature} · {m.libelle}
      </Badge>
      {valide && (
        <Badge variant="outline" className="border-emerald-400 text-emerald-800" title="Statut changé sur le site">
          validé sur le site
        </Badge>
      )}
    </span>
  );
}

/** Une fiche créée par l'import : masquée (hors des réponses publiques) ou publiée (lot L2, suite). */
export function BadgeVisibilite({ masquee }: { masquee: boolean }) {
  return masquee ? (
    <Badge variant="outline" className="border-amber-400 bg-amber-50 text-amber-900" title="Hors de toute réponse publique jusqu'à sa publication">
      <EyeOff className="mr-1 h-3 w-3" />
      masquée
    </Badge>
  ) : (
    <Badge variant="outline" className="border-emerald-400 text-emerald-800">
      <Eye className="mr-1 h-3 w-3" />
      publiée
    </Badge>
  );
}

export function BadgeOrigineDocument({ origine, origineIa }: { origine: string | null; origineIa?: string | null }) {
  if (!origine) return <Badge variant="outline" className="text-muted-foreground">origine non renseignée</Badge>;
  const libelle = ORIGINE_DOCUMENT_LIBELLE[origine] ?? origine;
  return (
    <Badge variant="outline" className={origine === "ia" || origine === "mixte" ? "border-violet-400 text-violet-800" : ""}>
      {libelle}
      {origineIa ? ` : ${origineIa}` : ""}
    </Badge>
  );
}

/** Une liste déroulante de filtre, avec l'entrée « Tous » (jamais de valeur vide : voir selectEmptyValue). */
export function Filtre({
  id,
  titre,
  valeur,
  onChange,
  options,
  tous = "Tous",
  extra,
  libelles,
}: {
  id: string;
  titre: string;
  valeur: string;
  onChange: (v: string) => void;
  options: Array<{ valeur: string | null; n: number }>;
  tous?: string;
  extra?: Array<{ valeur: string; libelle: string }>;
  libelles?: Record<string, string>;
}) {
  return (
    <div className="space-y-1 min-w-[10rem]">
      <Label htmlFor={id}>{titre}</Label>
      <Select value={toSelectValue(valeur)} onValueChange={v => onChange(fromSelectValue(v))}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={EMPTY_SELECT_VALUE}>{tous}</SelectItem>
          {extra?.map(e => (
            <SelectItem key={e.valeur} value={e.valeur}>
              {e.libelle}
            </SelectItem>
          ))}
          {options
            .filter((o): o is { valeur: string; n: number } => !!o.valeur)
            .map(o => (
              <SelectItem key={o.valeur} value={o.valeur}>
                {libelles?.[o.valeur] ?? o.valeur} ({o.n})
              </SelectItem>
            ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** Lit un nombre positif dans la requête de l'adresse (?document=12). */
export function nombreDeLaRequete(search: string, cle: string): number | null {
  const v = new URLSearchParams(search).get(cle);
  if (!v || !/^\d+$/.test(v)) return null;
  const n = Number(v);
  return n > 0 ? n : null;
}

export function dateDuJour(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const TAILLE_PAGE = 100;
