/**
 * Lot S1 : les identifiants d'articles écrits dans le texte des sources d'un énoncé.
 *
 * Le texte reste dans la base : seuls les DOI et les PMID qu'il contient en sortent. Un DOI est lu
 * nu (« 10.1234/… ») ou dans une adresse ; un PMID, dans une adresse de PubMed seulement (un
 * nombre seul n'en est pas un).
 */
const PMID = /(?:pubmed\.ncbi\.nlm\.nih\.gov|ncbi\.nlm\.nih\.gov\/pubmed)\/(\d{1,9})(?!\d)/gi;
const DOI = /10\.\d{4,9}(?:\/|%2F)[^\s"<>[\]|«»]+/gi;
/** Le suffixe d'une page d'éditeur, qui n'appartient pas au DOI. */
const PAGE_D_EDITEUR = /\/(?:full|abstract|pdf|epdf|html)$/;

function decoder(texte: string): string {
  try {
    return decodeURIComponent(texte);
  } catch {
    return texte.replace(/%2F/gi, "/");
  }
}

/** Coupe à la première parenthèse fermante sans ouvrante : elle ferme la phrase ou le lien, pas le DOI. */
function jusquALaParentheseEnTrop(texte: string): string {
  let ouvertes = 0;
  for (let i = 0; i < texte.length; i++) {
    if (texte[i] === "(") ouvertes++;
    else if (texte[i] === ")" && --ouvertes < 0) return texte.slice(0, i);
  }
  return texte;
}

function nettoyerDoi(brut: string): string | null {
  const sansRequete = brut.split(/[?#]/)[0];
  const doi = jusquALaParentheseEnTrop(sansRequete.includes("%") ? decoder(sansRequete) : sansRequete)
    .replace(/[.,;:!'’*_…]+$/, "")
    .toLowerCase()
    .replace(PAGE_D_EDITEUR, "");
  return /^10\.\d{4,9}\/\S+$/.test(doi) ? doi : null;
}

export function extraireIdentifiants(texte: string | null | undefined): { dois: string[]; pmids: string[] } {
  const t = texte ?? "";
  const dois = [...t.matchAll(DOI)].map(m => nettoyerDoi(m[0])).filter((d): d is string => d !== null);
  return { dois: [...new Set(dois)], pmids: [...new Set([...t.matchAll(PMID)].map(m => m[1]))] };
}
