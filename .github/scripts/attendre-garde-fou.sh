#!/usr/bin/env bash
# Attend la fin du garde-fou du mode autonome sur un commit (lot E0).
#
#   GH_TOKEN=… .github/scripts/attendre-garde-fou.sh <dépôt> <commit>
#
# Réussit si la dernière exécution de garde-fou-autonome.yml pour ce commit est
# verte. Échoue si elle est rouge ou annulée, si aucune exécution n'apparaît,
# ou si l'attente dépasse la limite : dans le doute, on ne déploie pas.
#
# Variables facultatives : ATTENTE_MAX_SECONDES (2400), PAUSE_SECONDES (30).
set -euo pipefail

if [ "$#" -ne 2 ] || [ -z "$1" ] || [ -z "$2" ]; then
  echo "usage : attendre-garde-fou.sh <dépôt> <commit>" >&2
  exit 2
fi
depot="$1"
commit="$2"
limite="${ATTENTE_MAX_SECONDES:-2400}"
pause="${PAUSE_SECONDES:-30}"
workflow="garde-fou-autonome.yml"

debut="$(date +%s)"
while :; do
  # La liste est rendue de la plus récente à la plus ancienne.
  etat="$(gh api "repos/${depot}/actions/workflows/${workflow}/runs?head_sha=${commit}&per_page=1" \
    --jq '.workflow_runs[0] | if . == null then "absent" else "\(.status) \(.conclusion // "-")" end' || echo "erreur")"

  case "$etat" in
    "completed success")
      echo "Garde-fou vert sur ${commit}."
      exit 0
      ;;
    completed*)
      echo "Garde-fou terminé sans succès sur ${commit} (${etat#completed }) : pas de déploiement." >&2
      exit 1
      ;;
    *)
      echo "Garde-fou : ${etat}. Nouvelle lecture dans ${pause} s."
      ;;
  esac

  if [ $(($(date +%s) - debut)) -ge "$limite" ]; then
    echo "Le garde-fou n'a pas abouti sur ${commit} en ${limite} s (dernier état : ${etat}) : pas de déploiement." >&2
    exit 1
  fi
  sleep "$pause"
done
