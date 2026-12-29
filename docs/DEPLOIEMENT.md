# Déployer PERFUMUM hors de Manus

Ce guide installe PERFUMUM sur deux services :

- **TiDB Cloud Starter** pour la base de données (compatible MySQL), région Francfort ;
- **Render** pour l'application, région Francfort, à partir d'une image Docker déjà construite.

Il s'adresse à une personne qui n'est pas développeur. Chaque étape se fait dans un navigateur, sauf trois passages par un terminal : le chargement de la base, la création de l'empreinte du mot de passe administrateur et, une seule fois, la copie des fichiers hérités de Manus (étape 7). Les scripts qui lisent ou modifient la base déployée se lancent, eux, dans la page « Shell » du service Render, sans rien installer.

Comptez une à deux heures la première fois.

> **Avant de commencer.** Les écrans de TiDB Cloud et de Render changent régulièrement. Les étapes 1 à 6 et 9 ont été écrites sans pouvoir consulter leur documentation en ligne : les noms de boutons peuvent différer légèrement de ce que vous verrez. Les valeurs à saisir, elles, ne changent pas. Les points à vérifier sur place sont signalés par « À vérifier ». Les étapes 7 et 10 suivent la documentation de Render et de TiDB Cloud lue le 29.11.2026 (`render.com/docs/ssh`, `render.com/docs/disks`, `docs.pingcap.com/tidbcloud/backup-and-restore-serverless`).

## Vue d'ensemble

| Élément | Où | Rôle |
|---|---|---|
| Image Docker | GitHub (GHCR) | L'application, construite automatiquement à chaque modification du code |
| Base de données | TiDB Cloud Starter, Francfort | Les données |
| Service web | Render, Francfort | Fait tourner l'image |
| Disque de 1 Go | Render, monté sur `/app/uploads` | Les fichiers envoyés (images) |

Ce qu'il vous faut :

- un compte GitHub ayant accès au dépôt `gadatheo-design/perfumum-research` ;
- un compte TiDB Cloud et un compte Render ;
- un export de la base actuelle (un lot Dumpling : un dossier de fichiers, pas un seul `.sql`) et le kit de récupération, qui contient le script de chargement ;
- un ordinateur avec un terminal, le client `mysql`, `ssh`, `scp`, `tar`, `shasum` (ou `sha256sum`) et Node.js 22.

---

## 1. Créer la base TiDB Cloud Starter

1. Connectez-vous sur <https://tidbcloud.com>.
2. Créez un cluster (« Create Cluster ») :
   - offre : **Starter** ;
   - fournisseur et région : **AWS, Frankfurt (eu-central-1)** — *à vérifier : si Francfort n'est pas proposé pour l'offre Starter, choisissez la région européenne la plus proche et prenez la même côté Render si possible* ;
   - nom : `perfumum`.
3. Une fois le cluster prêt, ouvrez « Connect » :
   - type de point d'accès : **Public** ;
   - « Connect with » : **General** ;
   - cliquez sur « Generate Password » et **notez le mot de passe tout de suite** : il n'est affiché qu'une fois.
4. Relevez les quatre informations affichées :

   | Information | Exemple fictif |
   |---|---|
   | Hôte (host) | `gateway01.eu-central-1.prod.aws.tidbcloud.com` |
   | Port | `4000` |
   | Utilisateur (user) | `3xAmPlEpReFiX.root` |
   | Mot de passe | `MotDePasseFictif123` |

5. Créez la base vide. Dans l'éditeur SQL de TiDB Cloud (« SQL Editor »), exécutez :

   ```sql
   CREATE DATABASE perfumum;
   ```

### Composer `DATABASE_URL`

L'application reçoit ces informations en une seule ligne, sous cette forme :

```
mysql://UTILISATEUR:MOT_DE_PASSE@HOTE:4000/perfumum?ssl={"minVersion":"TLSv1.2","rejectUnauthorized":true}
```

Avec l'exemple fictif ci-dessus :

```
mysql://3xAmPlEpReFiX.root:MotDePasseFictif123@gateway01.eu-central-1.prod.aws.tidbcloud.com:4000/perfumum?ssl={"minVersion":"TLSv1.2","rejectUnauthorized":true}
```

Deux points d'attention :

- la fin `?ssl={…}` est **obligatoire** : TiDB Cloud refuse les connexions non chiffrées sur son point d'accès public ;
- si le mot de passe contient un caractère spécial (`@`, `:`, `/`, `#`, `?`, `%`), générez-en un autre plutôt que d'essayer de l'encoder.

### Charger l'export

L'export de la base est un **lot Dumpling** : un dossier qui contient, pour chaque table, un fichier de schéma et un ou plusieurs fichiers de données. Il ne se charge pas avec une seule commande `mysql < fichier.sql`.

Utilisez le script `perfumum-charger-tidb.sh` du **kit de récupération** (il n'est pas dans ce dépôt). Il fait trois choses :

1. il charge le lot dans la base TiDB Cloud créée ci-dessus ;
2. il compare, table par table, le nombre de lignes chargées à celui du lot ;
3. en mode `completer`, il reprend un chargement interrompu : il ne recharge que ce qui manque.

Son mode d'emploi (arguments, variables attendues) est en tête du script et dans la notice du kit : suivez-le tel quel, avec l'hôte, l'utilisateur et la base de l'étape précédente. Le mot de passe ne doit apparaître ni dans une commande enregistrée ni dans un fichier du dépôt.

Le chargement est terminé quand la comparaison des comptes ne signale **aucun écart**. S'il en reste, relancez en mode `completer` ; si l'écart persiste, notez la table et les deux nombres : c'est un cas à traiter avec un développeur, pas à contourner.

Contrôle rapide, dans l'éditeur SQL de TiDB Cloud :

```sql
USE perfumum;
SELECT COUNT(*) FROM molecules;
SELECT COUNT(*) FROM plants;
```

---

## 2. Préparer les secrets

Trois valeurs sont à fabriquer vous-même. Gardez-les dans un gestionnaire de mots de passe ; elles ne doivent jamais être écrites dans le dépôt.

**`JWT_SECRET`** — une longue chaîne aléatoire qui signe les sessions. Dans un terminal :

```bash
openssl rand -base64 36
```

**`ADMIN_PASSWORD_HASH`** — l'empreinte du mot de passe administrateur (le mot de passe lui-même n'est stocké nulle part). Depuis le dossier du dépôt :

```bash
node deploy/hash-password.mjs
```

Le script demande le mot de passe deux fois et affiche une ligne qui commence par `scrypt$`. Copiez-la en entier.

**`SITE_ACCESS_PASSWORD`** — le mot de passe partagé qui garde le site privé. Choisissez une phrase que vous pourrez communiquer aux personnes invitées. Il est distinct du mot de passe administrateur.

---

## 3. Autoriser Render à lire l'image

L'image est publiée sur le registre de GitHub (GHCR) à l'adresse :

```
ghcr.io/gadatheo-design/perfumum-research
```

Si le dépôt est privé, l'image l'est aussi et Render a besoin d'un jeton pour la télécharger.

1. Sur GitHub : votre photo → **Settings** → **Developer settings** → **Personal access tokens** → **Tokens (classic)** → **Generate new token (classic)**.
2. Cochez uniquement **`read:packages`**. Choisissez une date d'expiration et notez-la : à cette date, les déploiements échoueront tant que le jeton n'aura pas été renouvelé.
3. Copiez le jeton (il commence par `ghp_`).
4. Sur Render : paramètres du compte → **Registry Credentials** (ou « Container Registry Credentials ») → ajoutez un identifiant :
   - registre : **GitHub Container Registry** ;
   - nom d'utilisateur : votre identifiant GitHub ;
   - jeton : celui que vous venez de copier.

### Quelle étiquette d'image choisir

Chaque construction publie l'image sous plusieurs étiquettes :

| Étiquette | Contenu | Usage |
|---|---|---|
| `sha-` suivi des 40 caractères du commit | Une version précise, qui ne change jamais | **À préférer** : vous savez exactement ce qui tourne, et le retour en arrière est possible |
| `claude-charming-edison-6tnuvl` (nom de la branche de travail) | La dernière version de cette branche | Essais avant la bascule |
| `latest` | La dernière version de `main` **validée par le garde-fou** (posée seulement quand il est vert sur le même commit) | **L'image à inscrire dans Render** après la bascule (étape 9) |

Les étiquettes disponibles se lisent sur GitHub : page du dépôt → **Packages** → `perfumum-research`. Le résultat de chaque construction est dans l'onglet **Actions** → « Image Docker ».

---

## 4. Créer le service web sur Render

1. Sur <https://dashboard.render.com> : **New** → **Web Service**.
2. Source : **Existing Image** (« Deploy an existing image from a registry »).
3. Adresse de l'image, par exemple :

   ```
   ghcr.io/gadatheo-design/perfumum-research:sha-0123456789abcdef0123456789abcdef01234567
   ```

   Sélectionnez l'identifiant de registre créé à l'étape 3.
4. Réglages :
   - nom : `perfumum` ;
   - région : **Frankfurt (EU Central)** ;
   - type d'instance : **1c-2g** (1 processeur, 2 Go de mémoire). Il faut une offre payante : ni le disque persistant ni la session à distance (étape 7) ne sont proposés sur l'offre gratuite.
5. **Health Check Path** (dans les réglages avancés) : `/healthz`
6. Ajoutez les variables d'environnement de l'étape 6, puis le disque de l'étape 5, avant de valider.

### 5. Le disque persistant

Sans disque, les fichiers envoyés disparaissent à chaque redéploiement.

Dans les réglages avancés du service (« Disks » → « Add Disk ») :

| Champ | Valeur |
|---|---|
| Nom | `uploads` |
| Chemin de montage (Mount Path) | `/app/uploads` |
| Taille | `1 GB` |

À savoir :

- un service doté d'un disque ne tourne qu'en **un seul exemplaire** et s'interrompt **quelques secondes** à chaque redéploiement ;
- la taille d'un disque peut être augmentée plus tard, pas réduite ;
- *à vérifier au premier déploiement* : connectez-vous en administrateur et envoyez une image. Si l'envoi échoue avec une erreur de permission, le disque n'est pas inscriptible par l'application : signalez-le à un développeur (voir « Ce qui reste à vérifier » dans `docs/RAPPORT-LOT-1.md`).

### 6. Les variables d'environnement

À saisir dans **Environment** → « Add Environment Variable ». Toutes les valeurs ci-dessous sont **fictives**.

#### Obligatoires

| Variable | Exemple fictif | Rôle |
|---|---|---|
| `PERFUMUM_PLATFORM` | `standalone` | Mode autonome, sans Manus. L'image le définit déjà ; le répéter évite toute ambiguïté. |
| `DATABASE_URL` | `mysql://3xAmPlEpReFiX.root:MotDePasseFictif123@gateway01.eu-central-1.prod.aws.tidbcloud.com:4000/perfumum?ssl={"minVersion":"TLSv1.2","rejectUnauthorized":true}` | Adresse de la base (étape 1). |
| `JWT_SECRET` | `q7Jf2c…48 caractères aléatoires…Zx0=` | Signe les sessions et le cookie d'accès privé. Le changer déconnecte tout le monde. |
| `ADMIN_EMAIL` | `vous@example.org` | Adresse de connexion de l'administrateur. |
| `ADMIN_PASSWORD_HASH` | `scrypt$65536$8$1$c2VsZmljdGlm$ZW1wcmVpbnRlZmljdGl2ZQ==` | Empreinte du mot de passe administrateur (étape 2). Collez la ligne telle quelle, sans guillemets. |
| `STORAGE_PROVIDER` | `local` | Les fichiers envoyés vont sur le disque. Indispensable : sans cette variable, le stockage est désactivé en mode autonome et les fichiers déjà enregistrés ne sont plus servis sous `/files/`. |
| `STORAGE_LOCAL_DIR` | `/app/uploads` | Dossier du disque (étape 5). Doit être identique au chemin de montage. |
| `LLM_PROVIDER` | `disabled` | Désactive les fonctions qui appelaient le modèle de langage de Manus. |
| `NOTIFICATION_PROVIDER` | `disabled` | Désactive les notifications Manus ; elles sont seulement écrites dans le journal. |
| `SITE_ACCESS_PASSWORD` | `une-phrase-fictive-a-partager` | Garde tout le site privé (voir ci-dessous). Supprimez la variable le jour où le site devient public. |
| `PUBLIC_BASE_URL` | `https://perfumum.onrender.com` | Adresse publique du site, sans barre finale. Sert aux citations générées et à l'identification auprès des API scientifiques. À mettre à jour si vous branchez un nom de domaine. |

#### Recommandées

| Variable | Exemple fictif | Rôle |
|---|---|---|
| `TRUST_PROXY` | `1` | Render place un proxy devant l'application. Avec cette valeur, les limites d'essais et de débit comptent par visiteur ; sans elle, tous les visiteurs partagent le même compteur et huit erreurs de mot de passe bloquent tout le monde un quart d'heure. |
| `ADMIN_NAME` | `Administrateur` | Nom affiché pour le compte administrateur. |
| `PUBLIC_CONTACT_EMAIL` | `recherche@example.org` | Adresse de contact transmise aux API scientifiques et au service de géocodage (Nominatim). |
| `GEOCODING_PROVIDER` | `nominatim` | Recherche des coordonnées des terroirs. `nominatim` (valeur par défaut) ou `disabled`. |
| `OPENALEX_API_KEY` | `cle-fictive-a-remplacer` | Facultative. Clé d'OpenAlex, la source des articles (gratuite : [openalex.org/settings/api](https://openalex.org/settings/api)). Sans elle, l'usage léger reste gratuit ; avec elle, le budget est de 1 $ par jour et le débit de 30 requêtes par seconde. À saisir comme un secret : elle ne s'écrit jamais dans le dépôt. |
| `OPENALEX_PUBLIC_MIN_BUDGET_USD` | `0.02` | Facultative. Sous ce budget restant, une page publique qui interroge OpenAlex répond depuis le cache ou annonce que la source est indisponible ; l'administration garde le reste. `0.02` par défaut. |

La page **Administration → État des services** (`/admin/services`) montre ce qui est actif : modèle de langage, génération d'images, notifications, stockage, cartes, géocodage. Elle montre aussi OpenAlex : clé présente ou non, budget du jour utilisé et restant (lu auprès d'OpenAlex quand la clé est là ; sans clé, d'après la dernière réponse reçue).

#### À ne pas définir

- `PORT` : Render le fournit lui-même.
- `VITE_ANALYTICS_ENDPOINT` et les autres variables `VITE_…` : elles n'agissent qu'au moment où l'image est construite, pas ici. C'est le cas du fond de carte (`VITE_MAP_TILES_URL`, `VITE_MAP_ATTRIBUTION`) : pour en changer, définissez ces deux noms dans les variables du dépôt GitHub (**Settings** → **Secrets and variables** → **Actions** → **Variables**), relancez la construction de l'image et déployez-la. Sans elles, les cartes utilisent les tuiles d'OpenStreetMap.

### L'accès privé, en pratique

Tant que `SITE_ACCESS_PASSWORD` est défini :

- toute visite arrive d'abord sur la page `/acces`, qui demande le mot de passe ;
- le navigateur est ensuite reconnu pendant **30 jours** ;
- après **8 essais** erronés, il faut attendre un quart d'heure ;
- les moteurs de recherche sont écartés ;
- changer `SITE_ACCESS_PASSWORD` (ou `JWT_SECRET`) redemande le mot de passe à tout le monde : c'est le moyen de retirer l'accès à quelqu'un.

Pour administrer le site, il faut passer cette porte **puis** se connecter avec `ADMIN_EMAIL` et le mot de passe administrateur.

### Un site d'essai en lecture seule

Pour essayer une branche sur les vraies données sans toucher au site (lot X1), créez un **second** service web. Le site public ne change pas.

1. **Un compte de base qui ne peut que lire.** Dans l'éditeur SQL de TiDB Cloud (le nom porte le préfixe de votre cluster ; valeurs fictives) :

   ```sql
   CREATE USER '3xAmPlEpReFiX.lecture' IDENTIFIED BY 'MotDePasseFictif456';
   GRANT SELECT ON perfumum.* TO '3xAmPlEpReFiX.lecture';
   ```

   C'est lui qui protège les données ; la variable ci-dessous est un second garde-fou.
2. **Le service.** Comme à l'étape 4, avec l'étiquette de la branche, par exemple `ghcr.io/gadatheo-design/perfumum-research:claude-lot-x1-explorateur`. Pas de disque : les images envoyées ne s'affichent pas sur le site d'essai.
3. **Les variables.** Celles du site, sauf `DATABASE_URL` (le compte en lecture), `PUBLIC_BASE_URL` (l'adresse du second service), `JWT_SECRET` (une valeur nouvelle), et en plus `SITE_LECTURE_SEULE` à `1`. Ne copiez pas `LITTERATURE_FILE_AUTO`.
4. **Contrôle.** Un bandeau « Site d'essai — données réelles en lecture seule » est en haut de chaque page. Enregistrer quoi que ce soit répond « Site d'essai en lecture seule ».

5. **Un jeu de formes privé (facultatif, lot X1, parcours 2).** Dans le service d'essai, « Environment » puis « Secret Files » : ajoutez un fichier, par exemple `formes.json`, au format `perfumum-formes/1` (une liste d'objets). Render le sert sous `/etc/secrets/formes.json` ; donnez ce chemin à `JEU_LOCAL_PRIVE`. Le bandeau dit alors « + jeu local privé ». Au démarrage, le journal dit combien de formes sont lues, ou que le fichier est absent ou illisible ; le site démarre dans tous les cas. **Toute personne qui ouvre le site d'essai voit ces formes.** Ne posez jamais cette variable sur le site public, et ne versionnez pas le fichier.

   **La règle.** Le jeu n'est chargé que si `SITE_LECTURE_SEULE` vaut `1` **et** si `SITE_ACCESS_PASSWORD` est renseignée. S'il manque l'une des deux, le fichier n'est pas ouvert, aucune forme n'est montrée, le bandeau n'en parle pas, et le journal le dit en une ligne (avertissement), par exemple :

   ```
   jeu local privé : ignoré, le fichier n'est pas ouvert ; il manque SITE_ACCESS_PASSWORD ; le site sert sans lui
   ```

   Un objet, valeurs inventées ; seule `graphie` est obligatoire, `cible.type` vaut `plante`, `molécule` ou `énoncé` :

   ```json
   [
     {
       "graphie": "虛構木香",
       "ecriture": "han",
       "langue": "chinois classique",
       "translitteration": "xūgòu mùxiāng",
       "sens": "bois inventé",
       "traduction": { "texte": "le bois inventé", "auteur": "essai", "statut": "de travail" },
       "source": { "type": "livre", "reference": "Livre inventé", "lieu": "Ville inventée", "periode": "XIe siècle" },
       "cible": { "type": "plante", "id": 1 },
       "statut": "proposée"
     }
   ]
   ```

La connexion administrateur marche si ce compte s'est déjà connecté une fois au vrai site. Une fois l'essai fini, supprimez le service et le compte de base. Ne posez jamais `SITE_LECTURE_SEULE` sur le site public.

---

## 7. Fichiers hérités de Manus

Une opération, à faire une fois, avec l'aide d'un développeur si besoin.

Les dix-neuf images de l'interface qui venaient du stockage Manus (icônes de l'application, quelques illustrations) ont été retirées du code : il n'y a rien à copier pour elles. Conséquence visible : sur un téléphone, l'application installée sur l'écran d'accueil n'a pas d'icône propre.

**Images enregistrées en base.** Les fichiers envoyés du temps de Manus sont référencés en base par leur ancienne adresse. Il faut les copier sur le disque de Render, puis réécrire ces adresses.

> **Sur la nouvelle base seulement.** `migrate-media-urls.mjs` se lance depuis la page « Shell » du service Render : il y trouve la `DATABASE_URL` du service, c'est-à-dire la base TiDB Cloud de l'étape 1. Ne le lancez jamais sur la base d'origine (Manus) : `--appliquer` y casserait l'affichage des images.

> **Le kit le fait pour vous.** Le kit de récupération contient `perfumum-medias-render.sh`, qui enchaîne les étapes de copie et de contrôle décrites ci-dessous. Son mode d'emploi est en tête du script. Ce qui suit décrit ce qu'il fait, pour pouvoir le suivre ou le refaire à la main.

### Dresser la liste

Sur la page du service, dans Render, ouvrez **Shell**. Le dossier `deploy/` est dans l'image (depuis le lot B) : rien à installer, et aucune adresse de base à saisir. Le script suivant montre ce qu'il changerait, **sans rien écrire** :

```bash
cd /app && node deploy/migrate-media-urls.mjs --liste
```

Il affiche les tables et colonnes concernées, le nombre de lignes, puis une ligne par fichier : l'ancienne adresse, une tabulation, la **clé**. La clé est le chemin que le fichier doit avoir sous `/app/uploads` (par exemple `variety-images/rose.jpg`).

Résultat attendu sur la nouvelle base : **49 lignes dans 2 colonnes**, `sample_images.url` (17) et `variety_images.file_url` (32). C'est le résultat de l'essai à blanc du 16.11.2026 sur une copie de la même base. Un autre résultat n'empêche pas de continuer, mais se note et se signale avant `--appliquer`.

### Copier les fichiers hérités sur le disque

La copie passe par une session à distance (SSH) sur le service Render. Elle demande une image qui la permette : étiquette `sha-…` du lot 1 bis ou plus récente (voir `docs/RAPPORT-LOT-1.md`). Avec une image plus ancienne, la connexion est refusée.

**1. Préparer les fichiers et leurs empreintes.** Sur votre ordinateur, rangez les fichiers dans un dossier, ici `heritage/`, en respectant les clés : le fichier de clé `variety-images/rose.jpg` va dans `heritage/variety-images/rose.jpg`. Vérifiez le compte :

```bash
find heritage -type f | wc -l
```

Le nombre doit être celui de la liste. Créez ensuite, dans ce dossier, le fichier `SHA256SUMS` : une empreinte par fichier, qui servira à contrôler la copie sur le serveur.

```bash
(cd heritage && find . -type f ! -name SHA256SUMS -print0 | xargs -0 shasum -a 256 > SHA256SUMS)
```

(`shasum -a 256` existe sur Mac et sur la plupart des Linux ; `sha256sum` donne le même fichier.)

**2. Enregistrer une clé SSH.** Si vous n'en avez pas :

```bash
ssh-keygen -t ed25519 -C "perfumum-render"
```

Dans Render : **Account Settings** → section **SSH Public Keys** → **+ Add SSH Public Key**. Collez-y le contenu du fichier `.pub` (la clé **publique**, jamais l'autre).

**3. Composer la commande de connexion.** Elle a cette forme : l'identifiant du service, puis le serveur SSH de sa région.

```
ssh srv-0123456789abcdefghij@ssh.frankfurt.render.com
```

L'identifiant `srv-…` est celui du service web (*à vérifier : il se lit dans l'adresse de la page du service, `dashboard.render.com/web/srv-…`*). Dans les commandes qui suivent, remplacez `srv-…@ssh.frankfurt.render.com` par la vôtre.

**4. Reconnaître le serveur.** Render publie la clé d'hôte de chaque région dans sa documentation (<https://render.com/docs/ssh>). Celle de Francfort a pour empreinte :

```
SHA256:dBRrCEA0tBkvaYLzzDw/mzaANw6nUJO961Zx806spZs
```

À la première connexion, `ssh` affiche l'empreinte du serveur et demande confirmation : ne répondez `yes` que si elle est identique à celle-ci. Vous pouvez aussi inscrire la clé avant de vous connecter : copiez dans `~/.ssh/known_hosts` la ligne `ssh.frankfurt.render.com …` de la documentation, puis contrôlez-la :

```bash
ssh-keygen -lf ~/.ssh/known_hosts | grep dBRrCEA0tBkvaYLzzDw
```

**5. Tester l'écriture avant de copier.** Cette commande crée puis supprime un fichier vide sur le disque :

```bash
ssh srv-…@ssh.frankfurt.render.com 'touch /app/uploads/.essai-ecriture && rm /app/uploads/.essai-ecriture && echo "écriture possible"'
```

Elle doit répondre `écriture possible`. Trois autres issues :

- connexion refusée : la clé publique n'est pas enregistrée, ou l'image est trop ancienne. Arrêtez-vous ;
- `Permission denied` ou `No such file or directory` sur `/app/uploads` : le disque n'est pas monté à cet endroit ou n'est pas inscriptible (étape 5). Arrêtez-vous ;
- la connexion s'ouvre, mais la commande n'est pas exécutée (une session interactive s'ouvre, ou un message de refus s'affiche) : la documentation de Render ne dit pas si une commande passée ainsi est acceptée. Fermez la session et passez par la **voie de repli** (6 b).

**6 a. Copier, en un seul passage** (si le test a répondu `écriture possible`). Les fichiers sont emballés sur votre ordinateur et déballés sur le disque :

```bash
COPYFILE_DISABLE=1 tar -C heritage -cf - . | ssh srv-…@ssh.frankfurt.render.com 'tar -xf - -C /app/uploads'
```

`COPYFILE_DISABLE=1` évite, sur un Mac, d'ajouter des fichiers `._…` parasites ; ailleurs, il est sans effet. La commande ne supprime rien sur le disque ; un fichier de même clé est remplacé.

**6 b. Voie de repli : une archive envoyée par `scp`.** C'est la voie décrite par la documentation de Render. Fabriquez l'archive, puis envoyez-la sur le disque :

```bash
COPYFILE_DISABLE=1 tar -C heritage -cf heritage.tar .
scp -s heritage.tar srv-…@ssh.frankfurt.render.com:/app/uploads/
```

Puis, dans la page **Shell** du service, déballez-la et supprimez l'archive :

```bash
cd /app/uploads && tar -xf heritage.tar && rm heritage.tar
```

**7. Vérifier les fichiers, un par un.** Dans la page **Shell** du service (ou par `ssh … 'commande'` si le test de l'étape 5 a réussi) :

```bash
cd /app/uploads && sha256sum -c --quiet SHA256SUMS
```

La commande ne répond **rien** quand chaque fichier est présent et identique à l'original. Elle nomme tout fichier absent ou différent : recommencez alors la copie, sans passer à la suite. Ce contrôle remplace le simple comptage : il détecte aussi un fichier tronqué. Le fichier `SHA256SUMS` peut rester sur le disque.

### Réécrire les adresses en base

Faites un export de la nouvelle base. Puis, dans la page **Shell** du service :

```bash
cd /app && node deploy/migrate-media-urls.mjs --appliquer
```

Relancez ensuite avec `--liste` : il ne doit plus rien trouver. Enfin, ouvrez sur le site une page qui affiche une de ces images, ou directement `https://perfumum.onrender.com/files/<clé>`.

Copiez les fichiers **avant** `--appliquer` : dans l'ordre inverse, les images cesseraient de s'afficher le temps de la copie.

---

## 8. Vérifier que tout va bien

Ouvrez dans un navigateur, en remplaçant l'adresse par la vôtre :

```
https://perfumum.onrender.com/healthz
```

Réponse attendue :

```json
{"status":"ok","version":"1.0.0","commit":"0123456789abcdef0123456789abcdef01234567"}
```

- `commit` indique exactement quelle version du code tourne : il doit correspondre à l'étiquette `sha-…` déployée.
- Cette page répond même si la base est en panne : elle dit que l'application tourne, pas que les données sont joignables.

Contrôles à faire après chaque déploiement :

1. `/healthz` répond et affiche le bon `commit` ;
2. la page d'accueil demande le mot de passe d'accès, puis s'affiche ;
3. une fiche de molécule et une fiche de plante s'ouvrent avec leurs données (la base répond) ;
4. la connexion administrateur fonctionne ;
5. dans Render, l'onglet **Logs** ne montre pas de ligne `"level":"error"` répétée.

**Après chaque déploiement qui touche la base** (chargement, migration, `--appliquer`, nouvelle version qui change des requêtes), lancez en plus, dans la page **Shell** du service :

```bash
cd /app && node deploy/verifier-tidb.mjs
```

Ce script (ajouté au lot B) ne fait que lire : il n'envoie que des `SELECT`, `SHOW` et `EXPLAIN`. Il affiche une ligne par contrôle, « OK » ou « ÉCART », puis un bilan ; une ligne « INFO » renseigne sans contrôler (par exemple les molécules exclusives avec les couples créés par LOTUS, qui changent avec lui) ; rien dans sa sortie n'identifie la base. Un « ÉCART » se note avec la valeur lue et se signale à un développeur.

Render appelle lui-même `/healthz` en permanence : si l'application ne répond plus, il la redémarre, et un déploiement dont la nouvelle version ne répond pas n'est pas mis en service.

---

## 9. Mettre à jour (redéployer)

Render ne redéploie pas tout seul quand une nouvelle image est publiée.

### L'image inscrite dans Render : `:latest`

Dans Service → **Settings** → rubrique de l'image, inscrivez :

```
ghcr.io/gadatheo-design/perfumum-research:latest
```

**Pourquoi.** Render redéploie parfois de lui-même : quand une variable d'environnement est enregistrée, sur **Manual Deploy**, à la reprise après une suspension. Il reprend alors l'image inscrite dans ses réglages, pas celle du dernier « deploy hook ». Si les réglages portent une étiquette `sha-…`, c'est une ancienne version qui revient (constaté le 12.12 : l'image du 04.12 relancée à la reprise ; le 13.12 : `/healthz` affichait l'image des réglages après un déploiement accepté par le hook).

`latest` désigne toujours la dernière version de `main` **validée par le garde-fou** : elle n'est posée qu'une fois le garde-fou vert sur le même commit, par le travail « Déployer sur Render » (voir plus bas). Avec `:latest` dans les réglages, **Manual Deploy** → « Deploy latest reference » remet donc la dernière version validée.

**À la main.** **Manual Deploy** → « Deploy latest reference ». Pour une version précise, voir l'étape 10.

**Par « deploy hook ».** Render fournit une adresse secrète qui déclenche un déploiement : Service → **Settings** → **Deploy Hook**. Elle ressemble à :

```
https://api.render.com/deploy/srv-exemplefictif0000?key=CleFictive123
```

Pour redéployer l'étiquette actuelle :

```bash
curl -X POST 'https://api.render.com/deploy/srv-exemplefictif0000?key=CleFictive123'
```

Pour déployer une image précise, ajoutez son adresse, encodée, dans le paramètre `imgURL` :

```bash
curl -X POST 'https://api.render.com/deploy/srv-exemplefictif0000?key=CleFictive123&imgURL=ghcr.io%2Fgadatheo-design%2Fperfumum-research%3Asha-0123456789abcdef0123456789abcdef01234567'
```

(`%2F` remplace `/` et `%3A` remplace `:`.) *À vérifier dans la page « Deploy Hook » de Render, qui rappelle la forme exacte.*

Cette adresse vaut un mot de passe : quiconque la connaît peut redéployer le service. Ne la mettez ni dans le dépôt ni dans un message. Si elle fuit, Render permet de la régénérer.

### Automatiquement, à chaque modification de `main` (facultatif)

Depuis le lot E0, GitHub peut appeler ce « deploy hook » lui-même. Tant que vous n'avez rien configuré, rien ne change : Render ne se met pas à jour tout seul.

**Mettre en route.**

1. Dans Render : Service → **Settings** → **Deploy Hook** → copiez l'adresse, telle quelle (sans `imgURL`).
2. Dans GitHub : dépôt `gadatheo-design/perfumum-research` → **Settings** → **Secrets and variables** → **Actions** → **New repository secret** :
   - Name : `RENDER_DEPLOY_HOOK_URL` ;
   - Secret : l'adresse copiée.

   Ce champ est fait pour cela : GitHub ne réaffiche jamais la valeur, et la masque dans les journaux. Ne la collez nulle part ailleurs.
3. Toujours dans **Settings** → **Secrets and variables** → **Actions**, onglet **Variables** (pas « Secrets ») → **New repository variable** :
   - Name : `RENDER_SITE_URL` ;
   - Value : l'adresse du site, sans barre finale, par exemple `https://perfumum-research-sha.onrender.com`.

   Ce n'est pas un secret : elle sert à lire `/healthz` sur le site après le déploiement. Sans elle, la version en ligne n'est pas vérifiée (le résumé du travail le dit).

**Ce qui se passe ensuite**, à chaque modification de `main` (et seulement de `main`) :

1. l'image est construite et publiée, avec son étiquette `sha-…` (workflow « Image Docker », travail « Construire et publier ») ; pas encore `latest` ;
2. le travail « Déployer sur Render » attend la fin du garde-fou du mode autonome **sur le même commit** ;
3. si le garde-fou est vert, il marque cette image `sha-<commit>` comme `latest` (sans la reconstruire) ; les étapes 2 et 3 ont lieu **même sans le secret** ;
4. si le secret existe, il demande à Render de déployer exactement cette image : `imgURL` vaut `ghcr.io/gadatheo-design/perfumum-research:sha-<commit>`, encodée ;
5. Render déploie comme pour un déploiement manuel : la nouvelle version n'est mise en service que si `/healthz` répond (étape 8) ;
6. si la variable `RENDER_SITE_URL` existe, l'étape « Vérifier la version en ligne » lit `/healthz` sur le site toutes les 20 s, pendant 15 minutes au plus, jusqu'à y trouver ce commit. `/healthz` reste ouvert même derrière la porte d'accès privée.

Pour suivre : GitHub → onglet **Actions** → « Image Docker » → travail « Déployer sur Render ». Après le déploiement, `/healthz` doit donner le même `commit`.

**Une étape « Vérifier la version en ligne » rouge** veut dire : la demande de déploiement est partie et Render l'a acceptée, mais le site ne tourne pas sur ce commit au bout de 15 minutes. Le message donne le dernier commit lu sur le site, ou l'erreur. Causes possibles :

- le secret contient le hook d'**un autre service** Render : Render accepte, mais déploie ailleurs ;
- le déploiement a **échoué dans Render** (image introuvable, contrôle de santé raté…), et l'ancienne version reste en service ;
- Render a **remis l'image de ses réglages** (redéploiement de lui-même juste après) : vérifiez qu'ils portent bien `:latest`.

Que faire : Render → le service → onglet **Events**. Cherchez un déploiement à l'heure de l'étape : s'il n'y en a aucun, le hook vise un autre service (recopiez celui de ce service : **Settings** → **Deploy Hook**) ; s'il a échoué, son journal dit pourquoi.

Une réponse acceptée par le hook ne suffit pas : du 11 au 13.12, les appels ont été refusés (HTTP 409, puis 404) sans que le travail ne passe au rouge. C'est corrigé, et c'est pour cela que la version est désormais lue sur le site lui-même.

| Situation | Résultat |
|---|---|
| Le secret n'existe pas | Le travail attend le garde-fou et marque `latest`, puis s'arrête ; son résumé dit « aucun déploiement demandé » |
| Le garde-fou est rouge, annulé ou introuvable pour ce commit | **Ni `latest` ni déploiement** ; le travail est rouge et dit pourquoi. La version en service ne bouge pas |
| Render refuse l'appel (adresse régénérée, service supprimé…) | L'étape « Demander le déploiement à Render » est rouge et donne le code HTTP reçu. Mettez le secret à jour |
| Render accepte, mais le site ne passe pas à ce commit | L'étape « Vérifier la version en ligne » est rouge (voir plus haut). `latest` est déjà posée : c'est la version validée |
| La variable `RENDER_SITE_URL` n'existe pas | Pas de vérification ; le résumé dit « version en ligne non vérifiée » |
| Une nouvelle modification de `main` arrive pendant l'attente | L'ancienne exécution est annulée ; elle ne marque pas `latest`. Seule la plus récente marque et déploie |

**Arrêter.** Supprimez le secret `RENDER_DEPLOY_HOOK_URL` dans GitHub. Les mises à jour redeviennent manuelles.

**Deux points à connaître.**

- Après un retour en arrière (étape 10), la prochaine modification de `main` redéploiera la version la plus récente par le hook. Supprimez le secret le temps de corriger, si vous voulez rester sur l'ancienne.
- Une branche de travail (`claude/…`, `autonomie`) n'est jamais déployée automatiquement : son image est publiée, c'est tout.

*À vérifier sur place.* La documentation de Render (<https://render.com/docs/deploy-hooks>, section « Deploying from an image registry ») n'a pas pu être consultée depuis la session qui a écrit ce passage, le 06.12.2026 : le nom du paramètre (`imgURL`) et son encodage sont ceux déjà donnés plus haut. De mémoire de cette documentation, l'image passée doit venir du même dépôt d'images que celle du service — seule l'étiquette change —, ce qui est le cas ici. Faites un premier essai en surveillant l'onglet **Events** du service.

---

## 10. Revenir en arrière

Si une nouvelle version pose problème :

1. Service → onglet **Events** (ou **Deploys**) ;
2. repérez le dernier déploiement qui fonctionnait ;
3. cliquez sur **Rollback** en face.

Méthode sûre : inscrivez l'ancienne étiquette `sha-…` dans les réglages de l'image (Service → **Settings** → rubrique de l'image), à la place de `:latest`, et enregistrez. **Laissez-la tant que le problème dure** : un Rollback ou un « deploy hook » ne change pas les réglages, et Render y reviendrait au prochain redéploiement de lui-même (variable enregistrée, reprise après une suspension), c'est-à-dire à `:latest`. Chaque étiquette `sha-…` reste disponible sur GitHub.

Le problème corrigé, remettez `ghcr.io/gadatheo-design/perfumum-research:latest` dans les réglages (étape 9).

Ce que le retour en arrière ne fait **pas** :

- il ne touche ni à la base ni au disque. Si la nouvelle version avait modifié des données, elles restent modifiées ;
- pour la base, TiDB Cloud Starter fait une sauvegarde automatique **quotidienne** (« Backup » dans la page du cluster). Elle est gardée **1 jour** tant que le plafond de dépense du cluster est à 0, et jusqu'à **30 jours** (14 par défaut) avec un plafond supérieur à 0 ;
- une sauvegarde ne se restaure que vers une **nouvelle instance**, jamais par-dessus la base en service : après une restauration, il faut recomposer `DATABASE_URL` avec les informations de connexion de la nouvelle instance (étape 1) et la remplacer dans Render.

Avant une opération risquée (migration, `--appliquer`), faites vous-même un export.

---

## En cas de problème

| Symptôme | Cause probable | Que faire |
|---|---|---|
| Le déploiement échoue au téléchargement de l'image | Jeton GitHub expiré, ou étiquette inexistante | Renouvelez le jeton (étape 3) ; vérifiez l'étiquette dans **Packages** |
| Le service redémarre en boucle, journal : « JWT_SECRET est vide » | `SITE_ACCESS_PASSWORD` défini sans `JWT_SECRET` | Renseignez `JWT_SECRET` |
| `/healthz` répond mais les pages sont vides ou en erreur | Base injoignable | Vérifiez `DATABASE_URL`, en particulier la fin `?ssl={…}` et le mot de passe |
| « Trop d'essais » sur `/acces` pour tout le monde | `TRUST_PROXY` absent | Ajoutez `TRUST_PROXY=1`, attendez un quart d'heure |
| Connexion administrateur : « La connexion locale n'est pas configurée » | `ADMIN_PASSWORD_HASH` absent ou tronqué | Recollez l'empreinte entière |
| Les images envoyées disparaissent après un redéploiement | Disque absent, ou `STORAGE_LOCAL_DIR` différent du chemin de montage | Reprenez l'étape 5 |
| La connexion SSH au service est refusée | Clé publique non enregistrée dans le compte Render, ou image antérieure au lot 1 bis (pas de dossier `~/.ssh`) | Enregistrez la clé ; déployez une image récente (étape 9) |
| `ssh … 'commande'` ouvre une session au lieu d'exécuter la commande | Commande à distance non acceptée par Render | Voie de repli de l'étape 7 : `scp -s`, puis la page « Shell » |
| `sha256sum -c` nomme des fichiers | Copie incomplète ou fichier abîmé | Recommencez la copie (étape 7) avant `--appliquer` |
| Mot de passe d'accès accepté, puis redemandé aussitôt | Site consulté en `http://` | Utilisez l'adresse en `https://` |
