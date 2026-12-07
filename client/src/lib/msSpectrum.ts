/**
 * Pics d'un spectre de masse (`ms_spectra.spectrum_data`, colonne JSON).
 *
 * La page attend `{ peaks: [{ mz, intensity }, …] }`. La colonne peut porter
 * autre chose — la base de test y sème `[]` — et la page plantait en triant
 * une liste absente. Ici : la liste des pics lisibles, du plus intense au
 * moins intense, ou une liste vide ; la liste reçue n'est pas modifiée (elle
 * vient du cache des requêtes).
 */
import { decimalToNumber } from "./decimal";

export type SpectrumPeak = { mz: number; intensity: number };

export function spectrumPeaks(spectrumData: unknown): SpectrumPeak[] {
  if (spectrumData === null || typeof spectrumData !== "object" || Array.isArray(spectrumData)) return [];
  const raw = (spectrumData as { peaks?: unknown }).peaks;
  if (!Array.isArray(raw)) return [];

  const peaks: SpectrumPeak[] = [];
  for (const entry of raw) {
    if (entry === null || typeof entry !== "object") continue;
    const mz = decimalToNumber((entry as { mz?: unknown }).mz);
    const intensity = decimalToNumber((entry as { intensity?: unknown }).intensity);
    if (mz === null || intensity === null) continue;
    peaks.push({ mz, intensity });
  }
  return peaks.sort((a, b) => b.intensity - a.intensity);
}
