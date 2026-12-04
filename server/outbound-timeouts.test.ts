/**
 * Tout appel sortant porte un délai d'attente explicite (lot B, étape 6).
 * Un `fetch(` sans `signal` attend indéfiniment un service qui ne répond plus.
 * Utiliser `outboundSignal()` (server/_core/outbound.ts).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { OUTBOUND_LONG_TIMEOUT_MS, OUTBOUND_TIMEOUT_MS, outboundSignal } from "./_core/outbound";

function collect(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collect(full, out);
    else if (/\.ts$/.test(entry.name) && !/\.test\.ts$/.test(entry.name)) out.push(full);
  }
  return out;
}

/** Texte de chaque appel `fetch(…)`, parenthèses équilibrées. */
function fetchCalls(source: string): { line: number; text: string }[] {
  const calls: { line: number; text: string }[] = [];
  for (const match of source.matchAll(/(?<![\w.])fetch\(/g)) {
    let i = match.index! + match[0].length;
    for (let depth = 1; depth > 0 && i < source.length; i++) {
      if (source[i] === "(") depth++;
      else if (source[i] === ")") depth--;
    }
    calls.push({ line: source.slice(0, match.index).split("\n").length, text: source.slice(match.index, i) });
  }
  return calls;
}

describe("appels sortants", () => {
  it("chaque fetch( du serveur porte un signal de délai", () => {
    const root = path.resolve(import.meta.dirname);
    const offenders: string[] = [];
    let total = 0;
    for (const file of collect(root)) {
      for (const call of fetchCalls(fs.readFileSync(file, "utf8"))) {
        total++;
        if (!/\bsignal\b/.test(call.text)) offenders.push(`${path.relative(root, file)}:${call.line}`);
      }
    }
    expect(total).toBeGreaterThan(50);
    expect(offenders, `fetch( sans signal :\n${offenders.join("\n")}\n`).toEqual([]);
  });

  it("outboundSignal interrompt au délai demandé", async () => {
    expect(OUTBOUND_TIMEOUT_MS).toBe(15_000);
    expect(OUTBOUND_LONG_TIMEOUT_MS).toBe(120_000);
    const signal = outboundSignal(20);
    expect(signal.aborted).toBe(false);
    await new Promise(resolve => setTimeout(resolve, 60));
    expect(signal.aborted).toBe(true);
  });
});
