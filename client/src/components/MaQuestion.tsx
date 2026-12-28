/**
 * Lot X1, parcours 2 : « Ma question », un texte libre que rien n'interprète. Il vit dans l'adresse : il
 * suit le lecteur d'une vue à l'autre et revient avec « retour ». L'adresse s'écrit quand la frappe
 * s'arrête, ou en quittant le champ.
 */
import { useEffect, useId, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { QUESTION_MAX, lireQuestion } from "@shared/exploration";

export function MaQuestion({ question, changer }: { question: string | null; changer: (q: string | null) => void }) {
  const id = useId();
  const [texte, setTexte] = useState(question ?? "");
  const ecrite = useRef(question);
  const dernier = useRef(changer);
  dernier.current = changer;
  // L'adresse a changé sans nous (retour, avance) : le champ la suit.
  useEffect(() => {
    if (question === ecrite.current) return;
    ecrite.current = question;
    setTexte(question ?? "");
  }, [question]);
  const garder = (t: string) => {
    const q = lireQuestion(t);
    if (q === ecrite.current) return;
    ecrite.current = q;
    dernier.current(q);
  };
  useEffect(() => {
    const attente = setTimeout(() => garder(texte), 500);
    return () => clearTimeout(attente);
  }, [texte]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-xs text-muted-foreground">
        Ma question (elle reste dans l'adresse et vous suit ; rien ne l'interprète)
      </label>
      <Input id={id} dir="auto" className="h-9 max-w-2xl" maxLength={QUESTION_MAX} value={texte} placeholder="Ce que je cherche…" data-ma-question onChange={e => setTexte(e.target.value)} onBlur={() => garder(texte)} onKeyDown={e => e.key === "Enter" && garder(texte)} />
    </div>
  );
}
