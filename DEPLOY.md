# Mettre « Five du Mercredi » en ligne (gratuit)

Hébergement : **Cloudflare Pages** (site), **Supabase Free** (base et connexion),
**GitHub Actions** (maintien en activité et sauvegardes). Coût : 0 €.

> Tu as une Freebox Delta ou Ultra et préfères l'héberger chez toi ? Voir `DEPLOY_FREEBOX.md`.

## 1. Supabase

1. Projet **Free**, région **Paris**, Postgres par défaut.
2. **SQL Editor** : exécuter dans l'ordre les fichiers de `supabase/migrations/`, puis `supabase/seed.sql`.
3. **Authentication > Sign In / Providers > Email** : **Confirm email** activé (obligatoire pour la sécurité).
4. Noter l'**URL du projet** et la clé **publishable** (*Project Settings > API Keys*).

## 2. Cloudflare (Worker avec fichiers statiques)

La configuration est dans `wrangler.jsonc` (site statique, toute adresse inconnue renvoie l'application).

1. Crée un compte gratuit sur <https://dash.cloudflare.com/sign-up>.
2. **Compute > Workers & Pages > Create application** > **Import a repository** (GitHub).
3. **Connect GitHub** : autorise Cloudflare **uniquement sur le dépôt de l'application**
   (« Only select repositories »).
4. Réglages :
   - *Project name* : `five-du-mercredi` (**doit** correspondre au `name` de `wrangler.jsonc`)
   - *Build command* : `npm run build`
   - *Deploy command* : `npx wrangler deploy`
   - *Enable Preview builds* : désactivé
5. **Advanced settings > Build variables** :
   - `VITE_SUPABASE_URL` = URL du projet Supabase
   - `VITE_SUPABASE_ANON_KEY` = clé publishable
   - `NODE_VERSION` = `22`
6. **Deploy**. Environ 2 minutes plus tard, le site est en ligne sur
   `https://five-du-mercredi.<ton-sous-domaine>.workers.dev`.

À chaque envoi de code sur `main`, Cloudflare reconstruit et publie automatiquement.
Dans la suite du guide, remplace `https://five-du-mercredi.pages.dev` par cette adresse.

## 3. Brancher l'adresse publique

Remplace `https://five-du-mercredi.pages.dev` par ton adresse réelle si le nom diffère.

**Supabase > Authentication > URL Configuration**
- *Site URL* : `https://five-du-mercredi.pages.dev`
- *Redirect URLs* : garder `http://localhost:5173/**` et ajouter `https://five-du-mercredi.pages.dev/**`

**Google Cloud > Clients > ton client Web**
- *Origines JavaScript autorisées* : ajouter `https://five-du-mercredi.pages.dev`
- (l'URI de redirection Supabase ne change pas)

**Google Cloud > Branding**
- *Page d'accueil* : `https://five-du-mercredi.pages.dev`
- *Règles de confidentialité* : `https://five-du-mercredi.pages.dev/confidentialite`
- *Domaines autorisés* : ajouter `five-du-mercredi.pages.dev`
- Puis **Audience > Publier l'application** : tout le monde peut alors utiliser « Continuer avec Google ».

## 4. Envoi des emails (fortement conseillé)

L'envoi intégré de Supabase est très limité (quelques emails par heure, parfois réservé aux membres
de l'équipe du projet). Pour les confirmations d'inscription et « mot de passe oublié » :
**Supabase > Authentication > Emails > SMTP Settings** avec Gmail :
validation en deux étapes activée sur le compte Google, « mot de passe d'application » créé,
hôte `smtp.gmail.com`, port `465`, identifiant = l'adresse Gmail.

## 5. Tâches automatiques GitHub

Sur GitHub : **Settings > Secrets and variables > Actions > New repository secret**, crée :

| Nom | Valeur |
|---|---|
| `SUPABASE_URL` | URL du projet Supabase |
| `SUPABASE_ANON_KEY` | clé publishable |
| `SUPABASE_DB_URL` | Supabase > bouton **Connect** > **Session pooler** : chaîne `postgresql://…` avec le mot de passe de la base à la place de `[YOUR-PASSWORD]` |

Puis onglet **Actions** : lance une fois à la main **Maintien Supabase** et **Sauvegarde base**
(*Run workflow*) pour vérifier qu'elles passent au vert.

- **Maintien Supabase** : chaque jour, évite la mise en pause après 7 jours sans activité.
- **Sauvegarde base** : chaque dimanche, archive téléchargeable dans *Actions > (exécution) > Artifacts*,
  gardée 90 jours. Elle contient des données personnelles : le dépôt doit rester **privé**.

> GitHub met en pause les tâches planifiées d'un dépôt sans aucun envoi de code depuis 60 jours
> (un email prévient). Il suffit de cliquer sur **Enable workflow** dans l'onglet Actions.

**Restaurer** une sauvegarde (projet Supabase neuf, sans exécuter les migrations) :

```bash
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
