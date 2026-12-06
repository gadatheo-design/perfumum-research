#!/usr/bin/env bash
# Demande à Render de déployer une image précise (lot E0).
#
#   RENDER_DEPLOY_HOOK_URL=… .github/scripts/deployer-sur-render.sh <adresse de l'image>
#
# - Sans RENDER_DEPLOY_HOOK_URL : ne fait rien et réussit.
# - Avec : appelle le « deploy hook » du service, l'adresse de l'image passée,
#   encodée, dans le paramètre imgURL (docs/DEPLOIEMENT.md, étape 9).
#
# L'adresse du hook vaut un mot de passe : ce script ne l'affiche jamais, ni
# la réponse de Render. Il n'affiche que le code HTTP reçu.
#
# Vérifié par server/render-deploy-hook.test.ts, contre un faux serveur.
set -euo pipefail

if [ "$#" -ne 1 ] || [ -z "$1" ]; then
  echo "usage : deployer-sur-render.sh <adresse de l'image>" >&2
  exit 2
fi
image="$1"
hook="${RENDER_DEPLOY_HOOK_URL:-}"

if [ -z "$hook" ]; then
  echo "RENDER_DEPLOY_HOOK_URL n'est pas défini : aucun déploiement demandé."
  exit 0
fi

# Encode tout ce qui n'est pas lettre, chiffre, « - », « . », « _ » ou « ~ » :
# « / » devient %2F, « : » %3A, « @ » %40.
urlencode() {
  local LC_ALL=C texte="$1" resultat="" caractere code i
  for ((i = 0; i < ${#texte}; i++)); do
    caractere="${texte:i:1}"
    case "$caractere" in
      [A-Za-z0-9._~-]) resultat+="$caractere" ;;
      *)
        printf -v code '%%%02X' "'$caractere"
        resultat+="$code"
        ;;
    esac
  done
  printf '%s' "$resultat"
}

# L'adresse fournie par Render porte déjà « ?key=… ».
case "$hook" in
  *\?*) separateur="&" ;;
  *) separateur="?" ;;
esac

code_http="$(curl --silent --show-error --output /dev/null --write-out '%{http_code}' \
  --max-time 60 --request POST "${hook}${separateur}imgURL=$(urlencode "$image")")"

case "$code_http" in
  2??)
    echo "Render a accepté la demande de déploiement de ${image} (HTTP ${code_http})."
    ;;
  *)
    echo "Render a refusé la demande de déploiement de ${image} (HTTP ${code_http})." >&2
    exit 1
    ;;
esac
