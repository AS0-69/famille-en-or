# Mise en service

Sans base de données, l’application tourne en mode démo (un seul navigateur). Pour jouer en salle avec les téléphones, il suffit de relier Supabase au projet Vercel. **Aucune commande SQL à lancer** : les tables se créent toutes seules à la première partie.

## 1. Relier Supabase à Vercel (5 minutes)

1. Sur [vercel.com](https://vercel.com), ouvrir le projet **famille-en-or**, onglet **Storage**.
2. **Create Database**, choisir **Supabase**, région **Paris** (ou Francfort), offre gratuite.
3. Connecter la base au projet pour tous les environnements (Production, Preview, Development).

Vercel crée alors les variables nécessaires (`POSTGRES_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`…). Il n’y a rien à recopier.

## 2. Choisir un code animateur (conseillé)

Dans **Settings > Environment Variables**, ajouter `HOST_CODE` avec le code de votre choix. Il sera demandé une fois par appareil pour créer une partie (et donc voir les réponses). Sans `HOST_CODE`, tout le monde peut créer une partie.

## 3. Redéployer

**Deployments**, menu du dernier déploiement, **Redeploy**. Les variables ne s’appliquent qu’aux nouveaux déploiements.

## 4. Vérifier

1. Ouvrir `/animer` sur l’ordinateur relié au vidéoprojecteur, saisir le code animateur, créer une partie.
2. Avec un téléphone, scanner le QR code et entrer un pseudo.
3. Le pseudo apparaît dans la salle d’attente : tout fonctionne.

## Bon à savoir

- **Capacité de l’offre gratuite Supabase** : 200 connexions simultanées, soit environ 150 joueurs. Au-delà, passer à l’offre Pro.
- **Wi-Fi de la mosquée** : les joueurs n’ont pas de compte et aucune limite par adresse IP ne bloque un groupe connecté au même Wi-Fi.
- **Sécurité** : les tables sont dans un schéma privé (`quiz`) inaccessible depuis l’API publique de Supabase. L’état envoyé aux téléphones est signé par le serveur, ce qui empêche quiconque d’afficher un faux écran sur les téléphones des autres.
- **Données** : les parties sont effacées automatiquement après 24 heures.
- Si Supabase a été configuré en « canaux privés uniquement » (Realtime > Settings), réactiver **Allow public access** : les messages diffusés sont signés et ne contiennent aucune réponse.

## Avec un projet Supabase existant (sans l’intégration Vercel)

Ajouter à la main dans Vercel, depuis **Supabase > Connect** et **Project Settings > API Keys** :

| Variable | Valeur |
| --- | --- |
| `POSTGRES_URL` | chaîne de connexion « Transaction pooler » |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<projet>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | clé « publishable » (ou l’ancienne clé `anon`) |

Puis redéployer.
