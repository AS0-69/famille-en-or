# Quiz CIMG

Plateforme de quiz interactifs de la **CIMG Mosquée Bleue de Villefranche-sur-Saône** et de son organisation de jeunesse : l’écran de la salle affiche la partie, chacun joue depuis son téléphone (QR code ou code à 6 chiffres).

- **Une famille en or** : deux équipes, buzzer au face-à-face, propositions tapées au téléphone (correspondance tolérante aux fautes), validation orale par l’animateur, vol après 3 erreurs.
- **Quiz classique** : questions à choix, minuteur, points selon la rapidité et bonus de série, classement et podium.
- **Pause prière** à tout moment, **fiche animateur** avec les réponses, **reprise** de la partie si l’écran est rechargé.
- L’ancienne version (un seul écran) reste disponible sur `/legacy/index.html`.

## Démarrer

```bash
npm install
npm run dev          # http://localhost:3000
```

Sans configuration, l’application tourne en **mode démo** : ouvrez l’écran animateur et les « téléphones » dans des onglets du même navigateur. Pour jouer en salle avec de vrais téléphones, suivez [docs/MISE-EN-SERVICE.md](docs/MISE-EN-SERVICE.md) (Supabase, environ 15 minutes).

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur de développement |
| `npm run build` / `npm start` | Build et serveur de production |
| `npm test` | Tests unitaires (moteurs, correspondance, pseudos) et tests SQL de la migration sur Postgres (PGlite) |
| `npm run lint` / `npm run typecheck` | Qualité du code |
| `npm run seed` | Régénère `supabase/seed.sql` après une modification de `content/` |
| `node tests/e2e/demo-game.mjs` | Partie complète automatisée dans Chrome (mode démo, serveur lancé) |

## Architecture

```text
content/                    Questions (source de vérité, relues dans les pull requests)
supabase/migrations/        Schéma, RLS, fonctions de jeu, autorisations Realtime
supabase/seed.sql           Copie du contenu pour la base (générée)
src/features/game/          Moteurs de jeu purs (règles, points, vue publique), correspondance, pseudos
src/features/backend/       Transport : mode démo (BroadcastChannel) ou Supabase (RPC + Realtime)
src/features/host/          Préparation, écran de la salle, fiche animateur
src/features/player/        Interface joueur (mobile)
public/legacy/              Version 2 (un seul écran), conservée
```

L’écran de la salle **détient l’état de la partie** et applique les règles (fonctions pures testées). Les téléphones n’envoient que des actions (répondre, buzzer, proposer), qui passent par la base : identité vérifiée, horodatage serveur, limites anti-abus. Les téléphones ne reçoivent qu’une **vue publique** qui ne contient jamais une bonne réponse avant la révélation. Le document d’architecture complet est dans le projet Claude « CIMG ».

## Contenu religieux

Aucune question religieuse n’est jouable sans **validation d’un relecteur désigné par la CIMG** (la base refuse le statut « validé » sans nom de relecteur). Les hadiths proviennent de sources identifiées, avec référence et lien sunnah.com ; seuls les hadiths sahih ou hasan sont admis. Voir [content/RELECTURE.md](content/RELECTURE.md).

---

Développé pour la CIMG Mosquée Bleue de Villefranche-sur-Saône et la Gençlik Teşkilatı. Version 2 : Ahmet-Selim Ozsoy.
