#!/usr/bin/env bash
# Vérifie que le site tourne sur un commit précis (mise en ligne, 14.12).
#
#   .github/scripts/verifier-en-ligne.sh <adresse du site> <commit>
#
# Lit <adresse du site>/healthz jusqu'à ce que son champ « commit » vaille
# <commit>. Réussit alors ; échoue si la limite est dépassée, en donnant le
# dernier commit lu ou la dernière erreur. Une réponse 2xx du deploy hook ne
# prouve pas qu'un déploiement a eu lieu (12 et 13.12) : seul le site le dit.
#
# /healthz est servi avant la porte d'accès privée (server/_core/index.ts,
# server/_core/accessGate.ts) : c'est ce que Render appelle pour ses
# contrôles de santé.
#
# N'affiche que le commit lu et l'état : ni l'adresse du site, ni le reste de
# la réponse.
#
# Variables facultatives : VERIFICATION_MAX_SECONDES (900), PAUSE_SECONDES (20).
# Vérifié par server/verifier-en-ligne.test.ts, contre un faux serveur.
set -euo pipefail

if [ "$#" -ne 2 ] || [ -z "$1" ] || [ -z "$2" ]; then
  echo "usage : verifier-en-ligne.sh <adresse du site> <commit>" >&2
  exit 2
fi
site="${1%/}"
commit="$2"
limite="${VERIFICATION_MAX_SECONDES:-900}"
pause="${PAUSE_SECONDES:-20}"

corps="$(mktemp)"
trap 'rm -f "$corps"' EXIT

debut="$(date +%s)"
while :; do
  if code_http="$(curl --silent --output "$corps" --write-out '%{http_code}' \
      --max-time 20 "${site}/healthz" 2>/dev/null)"; then
    case "$code_http" in
      2??)
        lu="$(jq -er '.commit | strings' "$corps" 2>/dev/null || true)"
        if [ -z "$lu" ]; then
          etat="réponse de /healthz illisible (HTTP ${code_http})"
        elif [ "$lu" = "$commit" ]; then
          echo "Le site tourne sur ${commit}."
          exit 0
        else
          etat="dernier commit lu : ${lu}"
        fi
        ;;
      *) etat="/healthz a répondu HTTP ${code_http}" ;;
    esac
  else
    etat="site injoignable (curl, code $?)"
  fi
  echo "En attente de ${commit} : ${etat}."

  if [ $(($(date +%s) - debut)) -ge "$limite" ]; then
    echo "Le site ne tourne pas sur ${commit} au bout de ${limite} s (${etat})." >&2
    exit 1
  fi
  sleep "$pause"
done
