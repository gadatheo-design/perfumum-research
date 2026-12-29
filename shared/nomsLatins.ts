/** Lot X1 : comparer deux noms latins sans leur auteur (« fiches peut-être équivalentes »). */
const GENRE = /^×?[A-Z][a-zà-ÿë-]+$/;
const EPITHETE = /^×?[a-zà-ÿë][a-zà-ÿë-]*$/;
const RANG = /^(subsp|ssp|var|subvar|f|forma|nothosubsp|nothovar)\.$/;
const HYBRIDE = new Set(["×", "x"]);

/**
 * « Zorbalia fictiva (L.) Aut. » → « Zorbalia fictiva » ; null pour un genre seul, « sp. », ou un texte
 * qui n'est pas un nom latin. L'orthographe n'est pas corrigée : deux graphies d'une même épithète
 * restent deux noms. (La même lecture que nomSansAuteur, deploy/nettoyage/n3b-commun.mjs ; un test veille.)
 */
export function nomLatinSansAuteur(nom: string | null | undefined): string | null {
  const mots = String(nom ?? "").trim().split(/\s+/).filter(Boolean);
  if (!GENRE.test(mots[0] ?? "")) return null;
  const garde = [mots[0]];
  for (let i = 1; i < mots.length; i++) {
    const m = mots[i];
    if (HYBRIDE.has(m)) garde.push("×");
    else if (/^(ex|et|in|sp|spp)\.?$/.test(m)) break;
    else if (EPITHETE.test(m)) garde.push(m);
    else if (RANG.test(m) && EPITHETE.test(mots[i + 1] ?? "")) garde.push(m);
    else break;
  }
  return garde.some((m, i) => i > 0 && m !== "×" && !RANG.test(m)) ? garde.join(" ") : null;
}

/** Une liste JSON de textes, telle que la base la rend (déjà décodée, ou en texte). */
export function listeDeTextes(v: unknown): string[] {
  let lu = v;
  if (typeof v === "string") {
    try {
      lu = JSON.parse(v);
    } catch {
      return v.trim() ? [v.trim()] : [];
    }
  }
  if (typeof lu === "string") return lu.trim() ? [lu.trim()] : [];
  return Array.isArray(lu) ? [...new Set(lu.filter((x): x is string => typeof x === "string").map(x => x.trim()).filter(Boolean))] : [];
}
