# Contribuer au Quiz CIMG

Next.js 16 (App Router, Cache Components), TypeScript, Tailwind 4, Postgres (Supabase) et Supabase Realtime. Avant d’utiliser une API Next.js, vérifier la documentation de la version installée dans `node_modules/next/dist/docs/` : cette version change plusieurs conventions.

## Avant chaque commit

```bash
npm run lint && npm run typecheck && npm test && npm run build
```

Après une modification d’interface : `npm start`, puis `npm run e2e`.

## Règles du projet

1. **Contenu religieux.** Jamais de texte du Coran ou d’un hadith écrit ou reformulé de mémoire. Le texte vient d’une source identifiée (recueil et numéro, lien sunnah.com) et le hadith est sahih ou hasan. Les questions religieuses validées par la CIMG portent `review.status = "approved"` et `reviewedBy = "CIMG"`. Les ajouts restent `proposed` (jouables) jusqu’à leur relecture ; `rejected` retire une question du jeu.
2. **Aucune réponse avant la révélation.** Seul `toPublic()` (`src/features/game/engine.ts`) part vers les téléphones ; les tests vérifient l’absence de fuite. Ne jamais importer `src/features/content/server.ts` dans un composant client.
3. **Valeurs de la plateforme.** Pas de musique, pas de jeux de hasard ou de mise, rien de contraire à l’éthique musulmane (porc, alcool, fêtes non musulmanes…). Avatars sans visages humains, pas de discussion libre entre joueurs.
4. **Pseudos.** La liste de mots refusés et la normalisation existent en TypeScript (`nickname.ts`, `matching.ts`) et en SQL (`src/server/schema.ts`). Les modifier ensemble ; un test vérifie qu’elles donnent le même verdict.
5. **Base de données.** Tout vit dans le schéma `quiz`, créé et mis à jour automatiquement (`src/server/db.ts`). Toute modification de `SCHEMA_SQL` doit rester idempotente et s’accompagner d’une hausse de `SCHEMA_VERSION`.

## Contenu

Les questions sont dans `content/` (format décrit dans `content/README.md`). Le serveur les lit directement : un déploiement suffit à les mettre en ligne. `npm test` vérifie les identifiants, les barèmes, les niveaux et les intitulés.

## Style

- Interface et textes en français, formules respectueuses (ﷺ) conservées.
- Accessibilité : formes en plus des couleurs pour les réponses, texte foncé sur les couleurs d’équipe (contraste AA), mouvements réduits respectés.
- Composants communs dans `src/components/ui.tsx`, palette et animations dans `src/app/globals.css`.
