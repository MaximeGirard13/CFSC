# Mettre « Classico Social Club » en ligne (gratuit)

Hébergement : **Cloudflare Pages** (site), **Supabase Free** (base et connexion),
**GitHub Actions** (maintien en activité et sauvegardes). Coût : 0 €.

## 1. Supabase

1. Projet **Free**, région **Paris**, Postgres par défaut.
2. **SQL Editor** : exécuter dans l'ordre les fichiers de `supabase/migrations/`, puis `supabase/seed.sql`.
   Depuis la 064, chaque migration s'inscrit dans un registre (`select private.record_migration(N);` à la fin
   du fichier) : si une migration manque, l'onglet Administration l'affiche aux admins.
3. **Authentication > Sign In / Providers > Email** : **Confirm email** activé (obligatoire pour la sécurité).
4. Noter l'**URL du projet** et la clé **publishable** (*Project Settings > API Keys*).

## 2. Cloudflare (Worker avec fichiers statiques)

La configuration est dans `wrangler.jsonc` (site statique, toute adresse inconnue renvoie l'application).

1. Crée un compte gratuit sur <https://dash.cloudflare.com/sign-up>.
2. **Compute > Workers & Pages > Create application** > **Import a repository** (GitHub).
3. **Connect GitHub** : autorise Cloudflare **uniquement sur le dépôt de l'application**
   (« Only select repositories »).
4. Réglages :
   - *Project name* : `cfsc` (**doit** correspondre au `name` de `wrangler.jsonc`)
   - *Build command* : `npm run build`
   - *Deploy command* : `npx wrangler deploy`
   - *Enable Preview builds* : désactivé
5. **Advanced settings > Build variables** :
   - `VITE_SUPABASE_URL` = URL du projet Supabase
   - `VITE_SUPABASE_ANON_KEY` = clé publishable
   - `NODE_VERSION` = `22`
6. **Deploy**. Environ 2 minutes plus tard, le site est en ligne sur
   `https://cfsc.<ton-sous-domaine>.workers.dev`.

À chaque envoi de code sur `main`, Cloudflare reconstruit et publie automatiquement.
`npm run build` lance d'abord les vérifications (`npm run check` : types, tests, scénarios SQL) :
si l'une échoue, le build s'arrête et la version en ligne reste inchangée.
Dans la suite du guide, remplace `https://cfsc.foot-club.workers.dev` par cette adresse.

## 3. Brancher l'adresse publique

Remplace `https://cfsc.foot-club.workers.dev` par ton adresse réelle si le nom diffère.

**Supabase > Authentication > URL Configuration**
- *Site URL* : `https://cfsc.foot-club.workers.dev`
- *Redirect URLs* : garder `http://localhost:5173/**` et ajouter `https://cfsc.foot-club.workers.dev/**`

**Google Cloud > Clients > ton client Web**
- *Origines JavaScript autorisées* : ajouter `https://cfsc.foot-club.workers.dev`
- (l'URI de redirection Supabase ne change pas)

**Google Cloud > Branding**
- *Page d'accueil* : `https://cfsc.foot-club.workers.dev`
- *Règles de confidentialité* : `https://cfsc.foot-club.workers.dev/confidentialite`
- *Domaines autorisés* : ajouter `foot-club.workers.dev` (Google exige le domaine de premier niveau)
- Puis **Audience > Publier l'application** : tout le monde peut alors utiliser « Continuer avec Google ».

## 4. Envoi des emails (fortement conseillé)

L'envoi intégré de Supabase est très limité (quelques emails par heure, parfois réservé aux membres
de l'équipe du projet). Pour les confirmations d'inscription et « mot de passe oublié » :
**Supabase > Authentication > Emails > SMTP Settings** avec Gmail :
validation en deux étapes activée sur le compte Google, « mot de passe d'application » créé,
hôte `smtp.gmail.com`, port `465`, identifiant = l'adresse Gmail.

### Modèles d'email : un code, pas de lien

Les filtres de messagerie d'entreprise (Mimecast, Safe Links…) bloquent les liens de confirmation ou les
ouvrent avant le joueur. L'appli demande donc de saisir un code. Dans **Supabase > Authentication >
Emails > Templates**, remplacer tout le contenu (*Body*) de ces deux modèles, sans y laisser de lien :

**Confirm sign up**, objet `Ton code Classico Social Club` :

```html
<h2>Bienvenue au Classico Social Club</h2>
<p>Voici ton code pour confirmer ton adresse email :</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
<p>Saisis-le dans l'application. Si tu n'as pas créé de compte, ignore cet email.</p>
```

**Reset password**, objet `Ton code pour changer de mot de passe` :

```html
<h2>Changer ton mot de passe</h2>
<p>Voici ton code :</p>
<p style="font-size:28px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
<p>Saisis-le dans l'application. Si tu n'as rien demandé, ignore cet email.</p>
```

### Règles de mot de passe (CNIL)

L'appli impose, à la création ou au changement d'un mot de passe : **12 caractères minimum** avec
majuscule, minuscule, chiffre et caractère spécial, et refuse les mots de passe connus dans des fuites
(contrôle anonyme Have I Been Pwned). C'est la recommandation de la CNIL (délibération 2022-100) pour
un mot de passe utilisé seul. Pour que **le serveur** applique la même règle (et pas seulement l'appli) :

**Supabase > Authentication > Sign In / Providers > Email** (ou *Providers > Email*) :
- *Minimum password length* : `12`
- *Password requirements* : `Lowercase, uppercase letters, digits and symbols`
- Laisser *Confirm email* activé.

Les mots de passe déjà créés avec l'ancienne règle (8 caractères) continuent de fonctionner pour se
connecter, mais seront refusés au prochain changement. La CNIL ne recommande plus de forcer un
renouvellement périodique. Le blocage après trop d'essais est assuré par Supabase (limites de débit
intégrées). Les connexions Google et par empreinte évitent d'avoir un mot de passe à retenir.

### Notification « dispos ouvertes » à l'heure prévue

La migration 020 programme dans la base une vérification toutes les 2 minutes (extension pg_cron) :
l'annonce part à l'heure d'ouverture même si personne n'a l'appli ouverte, et le match de la semaine
suivante est créé tout seul s'il manque.

Depuis la migration 025, l'heure d'ouverture suit une règle commune à tous les matchs : « X jours avant le
match, à telle heure » (Admin > Match & dispos > Ouverture des disponibilités > Automatique). Elle n'est
jamais avant la fin du match précédent. « Ouvrir maintenant » et « Sélection » ouvrent tout de suite,
sans tenir compte de cette règle (migration 026). Un match précis peut être « réglé à part » (case dans la même carte) :
il garde alors sa propre date d'ouverture, que la règle commune n'écrase pas (migration 027), même avant
la fin du match précédent (migration 028). Qui est prévenu : tout le groupe en « Automatique » et
« Ouvrir maintenant », seulement les joueurs cochés en « Sélection ». Personne n'est prévenu deux fois.

Pour vérifier que la tâche tourne (SQL Editor) :

```sql
select jobname, schedule, active from cron.job;
```

Si la migration affiche « pg_cron indisponible » : **Supabase > Integrations > Cron**, active l'extension,
puis exécute de nouveau seulement le dernier bloc de la migration 020 (de `do $cron$` à la fin). Pour arrêter la tâche : `select cron.unschedule('annonce-dispos');`

### Purge RGPD de nuit

La migration 023 programme chaque nuit (3 h 17 UTC, tâche `purge-rgpd`) : effacement des demandes
d'inscription de plus de 30 jours et du journal d'audit de plus de 90 jours, puis anonymisation des
fiches sans aucune activité (connexion, dispo, sélection) depuis 2 ans, administrateurs exceptés.
Les photos de ces fiches restent dans le stockage jusqu'au prochain clic sur « Purger maintenant »
(Administration > RGPD), qui efface les photos orphelines.

Vérifier : `select jobname, schedule, active from cron.job;` (les deux tâches `annonce-dispos` et
`purge-rgpd` doivent apparaître). Essai à blanc impossible : `select private.gdpr_nightly();` fait
réellement la purge.

### Notifications sur le téléphone, appli fermée (Web Push)

Une fois le script SQL des migrations 012 à 014 passé :

1. Ouvre le fichier `cles_push_A_SUPPRIMER.txt` (dossier temporaire de la session). Il contient les clés
   générées pour toi. **Ne le partage à personne, supprime-le quand tu as fini.**
2. **Supabase > Edge Functions > Secrets** : ajoute les 4 secrets du fichier
   (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `WEBHOOK_SECRET`).
3. **Supabase > Edge Functions > Deploy a new function > Via Editor** : nom `send-push`, colle le contenu de
   `supabase/functions/send-push/index.ts`, puis déploie. Dans les réglages de la fonction, désactive
   « Verify JWT » (l'appel est protégé par `WEBHOOK_SECRET`).
4. **SQL Editor** : exécute `create extension if not exists pg_net with schema extensions;` puis le bloc
   `insert into private.push_config …` du fichier de clés.
5. Chaque joueur active l'option dans **Mon compte > Notifications > Sur ce téléphone, même appli fermée**.
   Sur iPhone, l'appli doit d'abord être ajoutée à l'écran d'accueil (iOS 16.4 minimum).

La clé publique est déjà dans l'appli (`src/lib/env.ts`). Si tu régénères les clés, change-la aussi (ou définis
`VITE_VAPID_PUBLIC_KEY` dans les variables de build Cloudflare) : les anciens abonnements ne marcheront plus.

### Stats Footbar (onglet Stats)

Chaque joueur connecte son propre compte Footbar et retrouve la séance du match. Gratuit : l'offre « Discovery » de
l'API Footbar autorise 100 requêtes par semaine pour toute l'appli (chaque recherche de séance en coûte 2, et le
résultat est conservé). Seul le secret de l'application reste côté serveur.

1. Va sur **developers.footbar.com/register** (ton compte Footbar actuel convient), puis **developers.footbar.com/apps/create**.
2. Remplis : *Name* `Classico Social Club`, *Description* (affichée au joueur sur l'écran de consentement),
   *Redirect URIs* `https://cfsc.foot-club.workers.dev/stats` (exactement, avec https), *Scope* `read`.
3. **Note tout de suite le Client secret** : il ne sera plus affichable. Le Client id reste visible ensuite.
4. **Supabase > Edge Functions > Secrets** : ajoute `FOOTBAR_CLIENT_ID`, `FOOTBAR_CLIENT_SECRET` et `FOOTBAR_TOKEN_KEY`
   (clé de chiffrement, déjà générée dans `cles_push_A_SUPPRIMER.txt`).
5. **Edge Functions > Deploy a new function > Via Editor** : nom `footbar`, colle `supabase/functions/footbar/index.ts`.
   Cette fois, **laisse « Verify JWT » activé** (la fonction n'est appelée que par un joueur connecté).
6. Le Client id (public) est ensuite renseigné dans l'appli : dans `src/lib/env.ts`, ou `VITE_FOOTBAR_CLIENT_ID`
   dans les variables de build Cloudflare.

Règles Footbar à respecter (déjà appliquées) : consentement explicite du joueur, mention « stats powered by Footbar »,
jetons chiffrés, suppression des données sur demande, aucune publicité ni transfert à des tiers.

### Empreinte digitale / Face ID (passkeys)

**Supabase > Authentication > Passkeys** : activer *Enable Passkey authentication*, puis :
- *Relying Party Display Name* : `Classico Social Club`
- *Relying Party ID* : `cfsc.foot-club.workers.dev` (sans https://)
- *Relying Party Origins* : `https://cfsc.foot-club.workers.dev`

Ne plus changer ces valeurs ensuite : un changement d'identifiant ou de domaine rend inutilisables
toutes les empreintes déjà enregistrées. L'empreinte ne fonctionne donc que sur le site en ligne,
pas sur `localhost`. Chaque joueur l'active dans *Mon compte > Sécurité*, après une première
connexion par Google ou email.

## 5. Tâches automatiques GitHub

Sur GitHub : **Settings > Secrets and variables > Actions > New repository secret**, crée :

| Nom | Valeur |
|---|---|
| `SUPABASE_URL` | URL du projet Supabase |
| `SUPABASE_ANON_KEY` | clé publishable |
| `SUPABASE_DB_URL` | Supabase > bouton **Connect** > **Session pooler** : chaîne `postgresql://…` avec le mot de passe de la base à la place de `[YOUR-PASSWORD]` |
| `BACKUP_PASSWORD` | mot de passe long de ton choix, qui chiffre les sauvegardes. Garde-le dans ton gestionnaire de mots de passe : sans lui, une sauvegarde est illisible |

Puis onglet **Actions** : lance une fois à la main **Maintien Supabase** et **Sauvegarde base**
(*Run workflow*) pour vérifier qu'elles passent au vert.

- **Maintien Supabase** : chaque jour, évite la mise en pause après 7 jours sans activité.
- **Sauvegarde base** : chaque dimanche, archive `.7z` chiffrée (AES-256) téléchargeable dans
  *Actions > (exécution) > Artifacts*, gardée 30 jours. Sans le secret `BACKUP_PASSWORD`, la tâche
  échoue volontairement plutôt que de publier des données personnelles en clair. Le dépôt reste **privé**.

> GitHub met en pause les tâches planifiées d'un dépôt sans aucun envoi de code depuis 60 jours
> (un email prévient). Il suffit de cliquer sur **Enable workflow** dans l'onglet Actions.

**Restaurer** une sauvegarde (projet Supabase neuf, sans exécuter les migrations) :

```bash
7z x five-DATE.7z          # demande BACKUP_PASSWORD (ou double-clic avec 7-Zip / Keka)
tar -xzf five-DATE.tar.gz
psql "$URL_NOUVEAU_PROJET" -f comptes.sql
psql "$URL_NOUVEAU_PROJET" -f application.sql
```

Puis réexécuter les deux `create trigger on_auth_user_...` à la fin de `002_helpers_auth.sql`.

## 6. Sur les téléphones

- **Android (Chrome)** : menu ⋮ > *Installer l'application*.
- **iPhone (Safari)** : Partager > *Sur l'écran d'accueil*.

Ensuite : **Administration > Membres > Inviter** et partage le lien dans le groupe WhatsApp.

## En cas de problème

| Symptôme | Piste |
|---|---|
| Page blanche ou « Supabase n'est pas encore configuré » | Variables Cloudflare manquantes : corrige puis *Retry deployment* |
| Retour sur `localhost` après connexion Google | *Site URL* et *Redirect URLs* (étape 3) |
| Google : « Accès bloqué » ou `redirect_uri_mismatch` | Origines du client Google (étape 3), ou application encore en mode Test |
| Pas d'email reçu | SMTP (étape 4), dossier indésirables |
| Email de confirmation sans code, ou « lien non sûr » | Modèles d'email à remplacer (étape 4) |
