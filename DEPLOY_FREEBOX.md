# Mettre « Classico du Mercredi » en ligne sur une Freebox

> **Hébergement principal : voir `DEPLOY.md` (Cloudflare Pages, gratuit).**
> Ce guide-ci ne sert que pour héberger soi-même sur une VM de Freebox Delta ou Ultra
> (la Freebox Pop n'a pas de VM).

Guide pas à pas, pensé pour un débutant. Coût : 0 € (en plus de l'abonnement Free).
Compte 1 à 2 heures la première fois.

> **Avant de commencer** : la VM n'existe que sur certaines box (Freebox Delta et Ultra notamment).
> Vérifie que Freebox OS propose bien le menu **VMs**.

## 1. Créer le projet Supabase (base de données et connexion)

1. Crée un compte sur <https://supabase.com> (plan **Free**).
2. **New project** : région **Paris** (eu-west-3). Note le mot de passe de la base dans un gestionnaire de mots de passe.
3. Menu **SQL Editor** : copie puis exécute (**Run**) chaque fichier, **un par un et dans l'ordre** :
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_helpers_auth.sql`
   - `supabase/migrations/003_triggers.sql`
   - `supabase/migrations/004_rpc_members.sql`
   - `supabase/migrations/005_rpc_matches.sql`
   - `supabase/migrations/006_rpc_gdpr.sql`
   - `supabase/migrations/007_rls_realtime.sql`
   - `supabase/migrations/008_keepalive.sql`
   - puis `supabase/seed.sql` (groupe + tes deux comptes)
4. **Project Settings > API Keys** : note l'**URL du projet** et la clé publique (**anon** ou **publishable**).

## 2. Réglages d'authentification

Dans **Authentication** :

1. **Sign In / Providers > Email** : activé, et **Confirm email** activé.
   ⚠️ Ne le désactive jamais : sans confirmation, quelqu'un pourrait s'inscrire avec ton adresse et devenir admin.
2. **URL Configuration** :
   - *Site URL* : `https://<mon-domaine>.freeboxos.fr`
   - *Redirect URLs* : `https://<mon-domaine>.freeboxos.fr/**` et `http://localhost:5173/**`
3. **Emails > SMTP Settings** (fortement conseillé) : l'envoi intégré de Supabase est limité à
   quelques emails par heure. Gratuit avec Gmail : active la validation en deux étapes sur le compte
   Google, crée un « mot de passe d'application », puis saisis `smtp.gmail.com`, port `465`,
   ton adresse Gmail et ce mot de passe. (Alternative : Brevo, offre gratuite.)

## 3. « Continuer avec Google »

1. <https://console.cloud.google.com> : crée un projet « Classico du Mercredi ».
2. **Google Auth Platform** (écran de consentement) : type **Externe**, renseigne le nom et ton email,
   puis **publie** l'application.
3. **Clients > Créer un client OAuth** : type *Application Web*.
   - *Origines JavaScript autorisées* : `https://<mon-domaine>.freeboxos.fr` et `http://localhost:5173`
   - *URI de redirection autorisés* : `https://<ref-projet>.supabase.co/auth/v1/callback`
     (Supabase l'affiche dans la page du fournisseur Google)
4. Dans Supabase, **Authentication > Providers > Google** : colle l'ID client et le code secret, active.

## 4. Essayer sur ton PC

Crée un fichier `.env.local` à la racine du projet :

```
VITE_SUPABASE_URL=https://xxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=ta-cle-publique
```

Puis, dans un terminal ouvert dans le dossier :

```powershell
npm install
```

```powershell
npm run dev
```

Ouvre <http://localhost:5173> et connecte-toi avec ton compte Google.

## 5. Préparer la VM sur la Freebox

1. Freebox OS (<http://mafreebox.freebox.fr>) > **VMs** > **Ajouter** : image **Debian** (ARM64),
   1 vCPU, **1 Go de RAM**, 10 Go de disque. Choisis un identifiant et un mot de passe solides.
2. **Paramètres de la Freebox > Mode avancé > DHCP** : donne un **bail statique** à la VM
   (son IP locale ne changera plus, par exemple `192.168.1.50`).
3. Connecte-toi à la VM depuis ton PC (remplace identifiant et IP) :

```powershell
ssh monlogin@192.168.1.50
```

4. Dans la VM, installe Docker (script officiel) puis reconnecte-toi :

```bash
sudo apt update && sudo apt install -y git curl
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER && exit
```

## 6. Installer l'application

**Avec GitHub** (recommandé) : dans la VM, `git clone` ton dépôt privé (GitHub demandera un jeton
d'accès à la place du mot de passe).

**Sans GitHub** : depuis ton PC, copie le dossier **sans** `node_modules` ni `dist` avec un outil comme WinSCP.

Puis, dans le dossier de l'application sur la VM :

```bash
cp .env.example .env
nano .env        # renseigne tes valeurs
chmod 600 .env
docker compose up -d --build
```

Vérifie depuis ton PC : `http://192.168.1.50:8080`.

## 7. HTTPS avec ton domaine freeboxos.fr

Freebox OS ne propose pas de reverse proxy pour les VM : son certificat ne couvre que sa propre
interface. C'est le conteneur **Caddy** (profil `https`) qui obtient et renouvelle le certificat
Let's Encrypt.

1. **Adresse IP full-stack** : dans ton espace abonné Free (*Ma Freebox > Demander une adresse IP fixe V4 full-stack*),
   puis redémarre la box. Sans cela, les ports 80 et 443 ne sont pas disponibles.
2. **Nom de domaine** : Freebox OS > **Paramètres > Nom de domaine** : réserve `<mon-nom>.freeboxos.fr`.
3. **Libérer les ports** : si l'accès distant à Freebox OS utilise les ports 80 ou 443, change-les
   (**Paramètres > Gestion des accès**).
4. **Gestion des ports** : redirige le port **TCP 80** puis le port **TCP 443** vers l'IP de la VM
   (mêmes numéros). Ne redirige **pas** le port 22 ni le 8080.
5. Dans `.env` : `DOMAIN=<mon-nom>.freeboxos.fr` et `COMPOSE_PROFILES=https,backup`, puis :

```bash
docker compose up -d
docker compose logs -f https
```

L'application répond sur `https://<mon-nom>.freeboxos.fr`.

Si Let's Encrypt refuse le certificat pour le domaine `freeboxos.fr` (message dans les journaux),
prends un sous-domaine gratuit (par exemple DuckDNS) pointant vers l'IP fixe de ta box,
mets-le dans `DOMAIN` et mets à jour les URL des étapes 2 et 3.

## 8. Installer l'application sur les téléphones

- **Android (Chrome)** : menu ⋮ > *Installer l'application*.
- **iPhone (Safari)** : bouton Partager > *Sur l'écran d'accueil*.

Ensuite : **Administration > Membres > Inviter** pour partager le lien dans le groupe WhatsApp.

## Mettre à jour

```bash
git pull
docker compose up -d --build
```

S'il y a un nouveau fichier dans `supabase/migrations/`, exécute-le d'abord dans le SQL Editor.

## Sauvegardes

Une archive est créée au démarrage puis chaque dimanche à 3 h dans `backups/` (8 conservées).

```bash
docker compose logs backup                          # vérifier
docker compose run --rm --entrypoint sh backup /usr/local/bin/backup.sh   # sauvegarder maintenant
```

Ces archives contiennent des données personnelles : garde-les privées et recopie-en une de temps en
temps ailleurs que sur la box.

**Restaurer** (dans un projet Supabase **neuf et vide**, sans exécuter les migrations) :

```bash
mkdir restauration && tar -xzf backups/five-DATE.tar.gz -C restauration
psql "$URL_NOUVEAU_PROJET" -f restauration/comptes.sql
psql "$URL_NOUVEAU_PROJET" -f restauration/application.sql
```

La restauration ne reprend pas le déclencheur sur `auth.users` : réexécute ensuite les deux
instructions `create trigger on_auth_user_...` à la fin de `002_helpers_auth.sql`.
Teste cette procédure au moins une fois avant d'en avoir besoin.

## En cas de problème

| Symptôme | Piste |
|---|---|
| « Supabase n'est pas encore configuré » | `.env` incomplet : corrige puis `docker compose up -d --build` |
| Google renvoie une erreur `redirect_uri_mismatch` | URI de redirection de l'étape 3 incorrecte |
| Retour sur `localhost` après connexion | *Site URL* et *Redirect URLs* de l'étape 2 |
| Pas d'email reçu | Configure le SMTP (étape 2) et regarde les indésirables |
| Pas de HTTPS | Ports 80/443 redirigés ? IP full-stack ? `docker compose logs https` |
