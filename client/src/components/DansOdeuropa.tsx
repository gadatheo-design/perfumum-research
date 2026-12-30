/**
 * Lot V1 : les concepts d'Odeuropa qui portent le même identifiant Wikidata qu'une fiche. Calculé à la
 * lecture (D), jamais enregistré ; aucun texte d'Odeuropa n'est repris, le lien mène chez eux. Sans
 * correspondance, rien ne s'affiche.
 */
import { ExternalLink } from "lucide-react";
import { SigleProvenance } from "@/components/SigleProvenance";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";
import { adresseDansOdeuropa, lireAdresseOdeuropa } from "@shared/concepts";

export function LienOdeuropa({ uri }: { uri: string }) {
  const a = lireAdresseOdeuropa(uri);
  return (
    <a href={adresseDansOdeuropa(uri) ?? uri} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary underline underline-offset-4">
      {a ? `Odeuropa, « ${a.nom} », nº ${a.numero}` : uri}
      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    </a>
  );
}

export function DansOdeuropa({ type, id }: { type: "plante" | "matière"; id: number }) {
  const { data } = trpc.glossary.odeuropa.useQuery({ type, id }, { enabled: id > 0, retry: false, staleTime: 5 * 60_000 });
  if (!data?.concepts.length) return null;
  return (
    <Card className="mb-6" data-section="dans-odeuropa">
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">Dans les vocabulaires d'Odeuropa</CardTitle>
        <CardDescription>
          Même identifiant Wikidata ({data.qid}) que {type === "plante" ? "cette fiche" : "la plante de cette matière"} : un rapprochement calculé, à vérifier.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2">
          {data.concepts.map(c => (
            <li key={c.uri} className="flex flex-wrap items-center gap-2">
              <LienOdeuropa uri={c.uri} />
              <SigleProvenance provenance="D" avecStatut />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
