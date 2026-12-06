# Quiz CIMG

Les quiz de la **CIMG Mosquée Bleue de Villefranche-sur-Saône** : l’écran de la salle affiche la partie, chacun joue depuis son téléphone avec un code à 6 chiffres ou un QR code. Aucun compte à créer pour les joueurs.

## Jeux

- **Une famille en or** : de 2 à 8 équipes. Face-à-face au buzzer (si une équipe se trompe, les autres peuvent buzzer), propositions tapées au téléphone avec tolérance aux fautes, validation orale par l’animateur, vol après les erreurs, dernière manche à points doublés.
- **Quiz** : questions à choix, chacun pour soi ou de 2 à 8 équipes, avec six déroulés :
  - classique ;
  - parcours mixte (alterne les variantes ci-dessous) ;
  - manche rapide ;
  - mort subite ;
  - duel de buzzers ;
  - indices progressifs.
- **Trois niveaux** (facile, moyen, difficile) qui changent les questions posées, le temps de réponse, le barème et le nombre d’erreurs autorisées.
- **Pause prière** à tout moment, **fiche des réponses** pour l’animateur (ouvrable sur un téléphone), reprise de la partie si l’écran est rechargé.
- L’ancienne version sur un seul écran reste disponible sur `/legacy/index.html`.

Contenu : environ 150 questions de quiz dans 8 catégories (culture générale, histoire, géographie, sciences, sport, vie quotidienne, islam, hadiths) et environ 130 questions de sondage dans 11 catégories. Voir [content/README.md](content/README.md).

## Démarrer

```bash
npm install
npm run dev          # http://localhost:3000
```

Sans configuration, l’application tourne en **mode démo** : l’écran de la salle et les « téléphones » sont des onglets du même navigateur. Pour jouer en salle avec de vrais téléphones, il suffit de relier Supabase au projet Vercel : voir [docs/MISE-EN-SERVICE.md](docs/MISE-EN-SERVICE.md). La base se configure ensuite toute seule.

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur de développement |
| `npm run build` puis `npm start` | Build et serveur de production |
| `npm test` | Tests des moteurs de jeu, du contenu et du schéma de base (Postgres en mémoire) |
| `npm run lint`, `npm run typecheck` | Qualité du code |
| `npm run e2e` | Parties complètes automatisées dans Chrome (mode démo, serveur lancé) |

## Architecture

```text
content/                  Questions (source de vérité, lues directement par le serveur)
src/features/game/        Moteurs de jeu (règles, points, variantes), correspondance des réponses, pseudos
src/features/content/     Catalogue et tirage des questions par catégorie, niveau et déroulé
src/features/backend/     Transport : mode démo (onglets) ou en ligne (API + Supabase Realtime)
src/features/host/        Préparation, écran de la salle, fiche des réponses
src/features/player/      Interface joueur (mobile)
src/server/               Accès à Postgres, schéma créé automatiquement, jetons et signatures
src/app/api/              Routes serveur (entrée des joueurs, actions, publication de l’état)
public/legacy/            Version 2 (un seul écran), conservée
```

L’écran de la salle détient l’état de la partie et applique les règles. Les téléphones n’envoient que des actions (répondre, buzzer, proposer) au serveur, qui vérifie leur identité et les horodate. Ils ne reçoivent qu’une vue publique **signée** par le serveur, qui ne contient jamais une bonne réponse avant la révélation.

Pour les conventions de code, voir [CONTRIBUTING.md](CONTRIBUTING.md).

---

CIMG Mosquée Bleue de Villefranche-sur-Saône et Gençlik Teşkilatı. Version 2 : Ahmet-Selim Ozsoy.
