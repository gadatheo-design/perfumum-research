/**
 * Leaflet, rendu visible sous `window.L`.
 *
 * Les extensions de Leaflet (leaflet.markercluster) s'accrochent à la
 * variable globale `L`. Chargé comme module, Leaflet ne la crée pas : ce
 * fichier le fait, et doit être importé AVANT l'extension.
 */
import L from "leaflet";

if (typeof window !== "undefined") {
  (window as unknown as { L?: typeof L }).L = L;
}

export default L;
