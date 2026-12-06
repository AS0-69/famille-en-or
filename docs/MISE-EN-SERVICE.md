# Mise en service avec Supabase

Sans Supabase, l’application fonctionne en mode démo (un seul navigateur). Pour jouer en salle avec les téléphones, comptez une quinzaine de minutes, une seule fois.

## 1. Créer le projet Supabase

1. Sur [supabase.com](https://supabase.com), créer un projet (offre gratuite suffisante : 200 connexions simultanées).
2. Région : **Europe (Paris ou Francfort)**.

## 2. Créer la base

Dans **SQL Editor**, exécuter dans l’ordre :

1. tout le fichier `supabase/migrations/20261206000000_quiz_init.sql` ;
2. tout le fichier `supabase/seed.sql` (les questions).

Avec la CLI Supabase, l’équivalent est `supabase db push` puis l’exécution du seed.

## 3. Authentification

Dans **Authentication** :

1. **Sign In / Providers** : activer **Allow anonymous sign-ins** (les joueurs n’ont pas de compte) et garder **Email** activé (comptes animateurs).
2. **Rate Limits** : passer la limite **anonymous sign-ins** de 30 à **300 par heure**. Tous les téléphones connectés au Wi-Fi de la mosquée partagent la même adresse IP : avec la valeur par défaut, le 31e joueur de l’heure serait refusé.
3. **Users → Add user** : créer le compte animateur (e-mail + mot de passe, cocher « Auto confirm »).
4. Dans **SQL Editor**, donner le rôle à ce compte :

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'animateur@exemple.fr');
```

Rôles possibles : `pending` (par défaut, ne peut pas animer), `host` (anime), `reviewer` (relecteur, pour le futur studio), `admin`.

## 4. Brancher Vercel

Dans **Vercel → Project → Settings → Environment Variables**, ajouter (valeurs dans **Supabase → Project Settings → API Keys**) :

| Nom | Valeur |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<projet>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | clé « publishable » (ou l’ancienne clé `anon`) |

Puis **Redeploy**. Ces clés sont publiques par nature : la sécurité repose sur les règles de la base, pas sur leur secret. Ne jamais mettre la clé `service_role` / `secret` dans Vercel.

## 5. Vérifier

1. Ouvrir `/animer`, se connecter, créer une partie.
2. Avec un téléphone en 4G (pas le Wi-Fi), scanner le QR code et rejoindre.
3. Lancer la partie, répondre, vérifier le podium.

## Valider une question religieuse

Après relecture (voir `content/RELECTURE.md`), dans **SQL Editor** :

```sql
update public.content_questions
set review_status = 'approved', reviewed_by = 'Nom du relecteur', reviewed_at = now()
where id = 'ff-religion-03';
```

La base refuse la validation d’une question religieuse sans nom de relecteur. Si le texte d’une question validée change plus tard dans `content/`, `npm run seed` la remet automatiquement en relecture.

## Clé API sunnah.com (vérification des hadiths)

Demander une clé en ouvrant une issue sur [github.com/sunnah-com/api](https://github.com/sunnah-com/api) (modèle « Request for API access »), au nom de la CIMG. Une fois reçue, elle servira au script de vérification automatique des références (prévu dans le studio).
