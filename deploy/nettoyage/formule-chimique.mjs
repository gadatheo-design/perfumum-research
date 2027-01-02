/**
 * Lot D2a : les masses d'une formule brute, pour juger une masse molaire.
 *
 * `massesDeLaFormule("C₁₀H₁₈O")` → { moyenne: 154.25…, monoisotopique: 154.135… }, ou null si le texte
 * n'est pas une formule (« Mixture », vide, élément inconnu).
 *
 * Deux pièges : les chiffres en indice, et la charge finale. Dans « C15H11O6+ », le 6 compte les
 * oxygènes : seul le signe part.
 */

/** Masse atomique moyenne (IUPAC, valeurs conventionnelles) et masse de l'isotope le plus abondant. */
const ELEMENTS = {
  H: [1.008, 1.00782503], D: [2.014, 2.01410178], Li: [6.94, 7.01600344], B: [10.81, 11.00930536], C: [12.011, 12],
  N: [14.007, 14.003074], O: [15.999, 15.99491462], F: [18.998403, 18.99840316], Na: [22.98977, 22.98976928],
  Mg: [24.305, 23.9850417], Al: [26.981538, 26.98153853], Si: [28.085, 27.97692653], P: [30.973762, 30.973762],
  S: [32.06, 31.97207117], Cl: [35.45, 34.96885268], K: [39.0983, 38.96370649], Ca: [40.078, 39.96259086],
  Ti: [47.867, 47.94794198], Cr: [51.9961, 51.94050623], Mn: [54.938043, 54.93804391], Fe: [55.845, 55.93493633],
  Co: [58.933194, 58.93319429], Ni: [58.6934, 57.93534241], Cu: [63.546, 62.92959772], Zn: [65.38, 63.92914201],
  As: [74.921595, 74.92159457], Se: [78.971, 79.9165218], Br: [79.904, 78.9183376], Ag: [107.8682, 106.9050916],
  Sn: [118.71, 119.90220163], I: [126.90447, 126.9044719], Hg: [200.592, 201.9706434], Pb: [207.2, 207.9766525],
};

const INDICES = "₀₁₂₃₄₅₆₇₈₉";

/** Une partie sans point (« C10H18O », « (CH3)2S ») → [moyenne, monoisotopique], ou null. */
function masseDUnePartie(texte) {
  const m = /^(\d*)(.+)$/.exec(texte);
  if (!m) return null;
  const pile = [[0, 0]];
  const lu = /([A-Z][a-z]?)(\d*)|(\()|\)(\d*)/y;
  while (lu.lastIndex < m[2].length) {
    const x = lu.exec(m[2]);
    if (!x) return null;
    if (x[1]) {
      const e = ELEMENTS[x[1]];
      if (!e) return null;
      const n = x[2] === "" ? 1 : Number(x[2]);
      const haut = pile[pile.length - 1];
      haut[0] += e[0] * n;
      haut[1] += e[1] * n;
    } else if (x[3]) pile.push([0, 0]);
    else {
      if (pile.length < 2) return null;
      const n = x[4] === "" ? 1 : Number(x[4]);
      const [a, b] = pile.pop();
      const haut = pile[pile.length - 1];
      haut[0] += a * n;
      haut[1] += b * n;
    }
  }
  if (pile.length !== 1) return null;
  const n = m[1] === "" ? 1 : Number(m[1]);
  return [pile[0][0] * n, pile[0][1] * n];
}

export function massesDeLaFormule(formule) {
  const texte = String(formule ?? "")
    .replace(/[₀-₉]/g, c => String(INDICES.indexOf(c)))
    .replace(/\s+/g, "")
    // La charge : en exposant, entre parenthèses ou crochets, ou le seul signe final (« Ca+2 » : le chiffre après le signe en est).
    .replace(/[⁰¹²³⁴-⁹]*[⁺⁻]+$/, "")
    .replace(/[([]\d*[+\-−][)\]]$/, "")
    .replace(/[+\-−]+\d*$/, "")
    .replace(/^\[(.*)\]$/, "$1");
  if (!texte) return null;
  let moyenne = 0;
  let monoisotopique = 0;
  for (const partie of texte.split(/[·•.⋅*]/)) {
    const p = masseDUnePartie(partie);
    if (!p) return null;
    moyenne += p[0];
    monoisotopique += p[1];
  }
  return { moyenne, monoisotopique };
}

// ─── Lot N5b-1 : comparer deux formules élément par élément ──────────────────

/** Les symboles des éléments (D et T : deutérium et tritium, qu'une formule écrit parfois). */
const SYMBOLES = new Set(
  (
    "H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr " +
    "Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu " +
    "Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg " +
    "Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og D T"
  ).split(" ")
);
const EXPOSANTS = "⁰¹²³⁴⁵⁶⁷⁸⁹";

/** La charge finale et le reste : « C15H11O6+ » → [1, "C15H11O6"] ; « C2H8N2+2 » → [2, …] ; « X⁺ » → [1, …]. */
function separerLaCharge(texte) {
  let m = /([⁰¹²³⁴-⁹]*)([⁺⁻]+)$/.exec(texte);
  if (m) {
    const n = m[1] ? Number([...m[1]].map(c => EXPOSANTS.indexOf(c)).join("")) : m[2].length;
    return [m[2][0] === "⁺" ? n : -n, texte.slice(0, m.index)];
  }
  m = /[([](\d*)([+\-−])[)\]]$/.exec(texte);
  if (m) return [(m[1] ? Number(m[1]) : 1) * (m[2] === "+" ? 1 : -1), texte.slice(0, m.index)];
  m = /([+\-−]+)(\d*)$/.exec(texte);
  if (m) return [(m[2] ? Number(m[2]) : m[1].length) * (m[1][0] === "+" ? 1 : -1), texte.slice(0, m.index)];
  return [0, texte];
}

/** Une partie sans point (« 2H2O », « (CH3)2S ») → { élément: nombre }, ou null. */
function elementsDUnePartie(texte) {
  const m = /^(\d*)(.+)$/.exec(texte);
  if (!m) return null;
  const ajouter = (o, e, n) => {
    o[e] = (o[e] ?? 0) + n;
  };
  const pile = [{}];
  const lu = /([A-Z][a-z]?)(\d*)|(\()|\)(\d*)/y;
  while (lu.lastIndex < m[2].length) {
    const x = lu.exec(m[2]);
    if (!x) return null;
    if (x[1]) {
      if (!SYMBOLES.has(x[1])) return null;
      ajouter(pile[pile.length - 1], x[1], x[2] === "" ? 1 : Number(x[2]));
    } else if (x[3]) pile.push({});
    else {
      if (pile.length < 2) return null;
      const n = x[4] === "" ? 1 : Number(x[4]);
      const haut = pile.pop();
      for (const [e, c] of Object.entries(haut)) ajouter(pile[pile.length - 1], e, c * n);
    }
  }
  if (pile.length !== 1) return null;
  const k = m[1] === "" ? 1 : Number(m[1]);
  return Object.fromEntries(Object.entries(pile[0]).map(([e, c]) => [e, c * k]));
}

/**
 * Les éléments d'une formule brute et sa charge : `elementsDeLaFormule("C₁₀H₁₆O")` →
 * { elements: { C: 10, H: 16, O: 1 }, charge: 0 }. Indices en exposant bas, espaces, ordre des
 * éléments, parties séparées par un point (« C10H15NO.ClH ») : rien de cela ne compte. null si le
 * texte n'est pas une formule (vide, « Mixture », symbole inconnu, parenthèse ouverte).
 */
export function elementsDeLaFormule(formule) {
  const brut = String(formule ?? "")
    .replace(/[₀-₉]/g, c => String(INDICES.indexOf(c)))
    .replace(/\s+/g, "");
  if (!brut) return null;
  const [charge, sansCharge] = separerLaCharge(brut);
  const texte = sansCharge.replace(/^\[(.*)\]$/, "$1");
  if (!texte) return null;
  const elements = {};
  for (const partie of texte.split(/[·•.⋅*]/)) {
    const p = partie === "" ? null : elementsDUnePartie(partie);
    if (!p) return null;
    for (const [e, c] of Object.entries(p)) elements[e] = (elements[e] ?? 0) + c;
  }
  return { elements, charge };
}

/**
 * Deux formules, élément par élément : « même », « charge » (mêmes éléments, charge différente),
 * « différente », ou « illisible » si l'une n'est pas une formule.
 */
export function comparerFormules(a, b) {
  const x = elementsDeLaFormule(a);
  const y = elementsDeLaFormule(b);
  if (!x || !y) return "illisible";
  const cles = new Set([...Object.keys(x.elements), ...Object.keys(y.elements)]);
  for (const e of cles) if ((x.elements[e] ?? 0) !== (y.elements[e] ?? 0)) return "différente";
  return x.charge === y.charge ? "même" : "charge";
}
