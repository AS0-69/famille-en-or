# Quiz CIMG — consignes pour Claude

Plateforme de quiz (Une famille en or, quiz classique) pour la CIMG Mosquée Bleue de Villefranche-sur-Saône. Écran de salle + téléphones. Next.js 16 (App Router, Cache Components), TypeScript, Tailwind 4, Supabase. Voir aussi `AGENTS.md` (Next.js 16 : lire `node_modules/next/dist/docs/` avant d’utiliser une API).

## Commandes

- `npm test` : Vitest (unitaires + migration SQL sur PGlite). Doit rester vert.
- `npm run lint && npm run typecheck && npm run build` avant chaque commit.
- `npm run seed` après toute modification de `content/`.
- E2E : `npm run build && npm start`, puis `node tests/e2e/demo-game.mjs` (Playwright + Chrome).

## Règles non négociables

1. **Contenu religieux** : jamais de texte de Coran ou de hadith écrit ou reformulé de mémoire. Uniquement importé d’une source identifiée (référence + lien sunnah.com), grade sahih ou hasan. Toute question religieuse nouvelle ou modifiée a `review.status = "pending"` ; seul un relecteur humain la valide (`reviewedBy` obligatoire, contrainte SQL `religious_needs_reviewer`). Voir `content/RELECTURE.md`.
2. **Aucune réponse dans la vue publique** avant la révélation : `toPublic()` (src/features/game/engine.ts) est la seule chose envoyée aux téléphones ; les tests vérifient l’absence de fuite. Ne jamais importer `src/features/content/server.ts` dans un composant client.
3. **Valeurs de la plateforme** : pas de musique instrumentale par défaut, pas de jeux de hasard ou de mise, pas de contenu contraire à l’éthique musulmane (porc, alcool, fêtes non musulmanes, etc.), avatars sans visages humains, pas de chat libre.
4. **Pseudos** : la liste de mots refusés et la normalisation existent en double (TypeScript `nickname.ts` / `matching.ts` et SQL `nickname_ok` / `nickname_key`). Les modifier ensemble ; le test « cohérence SQL / TypeScript » le vérifie.

## Architecture

- `src/features/game/` : moteurs purs `reduce(state, event, now)`. L’hôte détient l’état ; horloge = celle du serveur (`session.now()`).
- `src/features/backend/` : interface `Backend` ; `local.ts` (mode démo, BroadcastChannel) et `supabase.ts` (RPC + Realtime privé). Choix automatique selon `NEXT_PUBLIC_SUPABASE_URL`.
- `supabase/migrations/` : tables sans politique d’accès direct ; tout passe par des fonctions `security definer` qui lèvent des erreurs `quiz:<code>` (traduites dans `friendly()`).
- Pages dynamiques : motif `params.then(...)` dans `<Suspense>` (Cache Components).

## Style

- Interface et textes en français ; formules respectueuses (ﷺ) conservées.
- Accessibilité : formes + couleurs pour les réponses, contraste AA, `prefers-reduced-motion` respecté.
- Composants communs dans `src/components/ui.tsx` ; couleurs dans `src/app/globals.css` (`@theme`).
