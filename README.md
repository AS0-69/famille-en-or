# Quiz CIMG

Les quiz de la **CIMG Mosquée Bleue de Villefranche-sur-Saône** : l’écran de la salle affiche la partie, chacun joue depuis son téléphone avec un code à 6 chiffres ou un QR code. Aucun compte à créer pour les joueurs.

## Jeux

- **Une famille en or** : de 2 à 8 équipes. Les réponses se donnent à l’oral et l’animateur les valide au tableau. L’animateur ouvre les buzzers pour le face-à-face (si une équipe se trompe, les autres peuvent buzzer), puis l’équipe qui a la main enchaîne. Après les erreurs autorisées, une autre équipe peut voler la cagnotte en une seule réponse. Dernière manche à points doublés (réglable).
- **Quiz** : questions à choix sur les téléphones, chacun pour soi ou de 2 à 8 équipes, avec six déroulés : classique, parcours mixte, manche rapide, mort subite, duel de buzzers, indices progressifs.
- **Vrai ou faux** : une affirmation, deux gros boutons sur le téléphone, la moitié du temps d’une question de quiz. Idéal pour lancer la soirée.
- **Qui suis-je ?** : un nouvel indice toutes les 10 secondes (ou tout de suite d’un clic, ou seulement au clic selon le réglage) ; le premier qui buzze choisit la réponse sur son téléphone. Buzz au 1er indice : barème plein, au 2e : deux tiers, au 3e : un tiers. Par équipes, une erreur bloque toute l’équipe et les points des joueurs s’additionnent.
- **Trois niveaux** (facile, moyen, difficile) qui changent les questions posées, le temps de réponse, le barème et le nombre d’erreurs autorisées.
- **Préparation en un écran** : on choisit le jeu, les réglages, un ou plusieurs thèmes, puis on lance.
- **Mes questions** : l’animateur écrit ses propres questions (QCM ou sondages) dans l’écran de préparation. Elles restent enregistrées sur son ordinateur, se modifient à tout moment, s’exportent dans un fichier pour être reprises sur un autre ordinateur, et peuvent être jouées seules ou mélangées aux thèmes. Pour un sondage, il suffit de ranger les réponses de la plus citée à la moins citée : les points se répartissent tout seuls.
- **Emblèmes** : chaque joueur choisit une illustration (lanterne, coupole, minaret, palmier, verre de thé…), affichée dans la couleur de son équipe.
- **Télécommande** sur le téléphone de l’animateur (QR code depuis l’écran de la salle) : réponses attendues, validation, erreurs, buzzers, passage à la suite.
- **Bruitages** synthétisés (buzzer, compte à rebours, bonne et mauvaise réponse, fin de manche), coupables à tout moment ; aucune musique.
- **Pause prière** à tout moment, reprise de la partie si l’écran est rechargé.

## Barème

| | Facile | Moyen | Difficile |
| --- | --- | --- | --- |
| Temps par question (quiz) | 30 s | 20 s | 15 s |
| Bonne réponse (quiz) | 500 à 250 | 1 000 à 500 | 1 500 à 750 |
| Erreurs avant le vol (famille en or) | 4 | 3 | 2 |

- Quiz : les points baissent linéairement avec le temps de réponse, de 100 % (réponse immédiate) à 50 % (dernière seconde). Manche rapide : temps × 0,4 et points × 1,5. Duel de buzzers : barème plein pour le premier qui répond juste. Indices : chaque indice dévoilé retire un tiers des points. Pas de bonus de série. Le score d’une équipe est la moyenne de ses joueurs.
- Une famille en or : chaque réponse trouvée ajoute ses points du sondage à la cagnotte (100 en tout par manche). L’équipe qui gagne la manche empoche la cagnotte, doublée à la dernière manche si l’option est active.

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
src/features/host/        Préparation, écran de la salle, télécommande
src/features/sound/       Bruitages (Web Audio)
src/features/player/      Interface joueur (mobile)
src/server/               Accès à Postgres, schéma créé automatiquement, jetons et signatures
src/app/api/              Routes serveur (entrée des joueurs, actions, publication de l’état)
```

L’écran de la salle détient l’état de la partie et applique les règles. Les téléphones n’envoient que des actions (répondre, buzzer) au serveur, qui vérifie leur identité et les horodate. Ils ne reçoivent qu’une vue publique **signée** par le serveur, qui ne contient jamais une bonne réponse avant la révélation.

Pour les conventions de code, voir [CONTRIBUTING.md](CONTRIBUTING.md).

---

CIMG Mosquée Bleue de Villefranche-sur-Saône et Gençlik Teşkilatı. Ahmet-Selim Ozsoy.
