/**
 * Génère supabase/seed.sql à partir des fichiers de content/.
 * À relancer après toute modification du contenu : `npm run seed`.
 * Le statut de relecture d'une question déjà validée en base n'est jamais rétrogradé par ce script
 * si le fichier dit « pending » : la décision du relecteur, prise dans la base, est conservée.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const read = f => JSON.parse(readFileSync(new URL(`../content/${f}`, import.meta.url), 'utf8'));
const pack = read('famille-en-or.json');
const quizzes = [read('quiz-culture-generale.json'), read('quiz-hadiths-essentiels.json')];

const q = v => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const json = v => `${q(JSON.stringify(v))}::jsonb`;

const collections = [];
const questions = [];
quizzes.forEach((z, i) => {
  collections.push([z.id, 'classic', z.title, z.description, z.religious ? '📖' : '🧠', z.religious, i]);
  z.questions.forEach((x, j) => questions.push([x.id, z.id, j, x.review.religious, x.review.status, x.review.reviewedBy, x.review.reviewedAt, x]));
});
pack.categories.forEach((c, i) => {
  collections.push([c.id, 'family-feud', c.name, c.religious ? 'Questions religieuses : jouables après validation du relecteur.' : '', c.emoji, c.religious, i]);
});
pack.questions.forEach((x, j) => questions.push([x.id, x.category, j, x.review.religious, x.review.status, x.review.reviewedBy, x.review.reviewedAt, x]));

const lines = [
  '-- Fichier généré par scripts/build-seed.mjs depuis content/. Ne pas modifier à la main.',
  'begin;',
  ...collections.map(
    ([id, mode, title, description, emoji, religious, position]) =>
      `insert into public.content_collections (id, mode, title, description, emoji, religious, position) values (${q(id)}, ${q(mode)}, ${q(title)}, ${q(description)}, ${q(emoji)}, ${religious}, ${position})\n  on conflict (id) do update set mode = excluded.mode, title = excluded.title, description = excluded.description, emoji = excluded.emoji, religious = excluded.religious, position = excluded.position;`,
  ),
  ...questions.map(
    ([id, col, position, religious, status, by, at, data]) =>
      `insert into public.content_questions (id, collection_id, position, religious, review_status, reviewed_by, reviewed_at, data) values (${q(id)}, ${q(col)}, ${position}, ${religious}, ${q(status)}, ${q(by)}, ${at ? `${q(at)}::timestamptz` : 'null'}, ${json(data)})\n  on conflict (id) do update set collection_id = excluded.collection_id, position = excluded.position, religious = excluded.religious, data = excluded.data,\n    review_status = case when public.content_questions.review_status = 'approved' and excluded.review_status = 'pending' and public.content_questions.data = excluded.data then public.content_questions.review_status else excluded.review_status end,\n    reviewed_by = case when public.content_questions.review_status = 'approved' and excluded.review_status = 'pending' and public.content_questions.data = excluded.data then public.content_questions.reviewed_by else excluded.reviewed_by end,\n    reviewed_at = case when public.content_questions.review_status = 'approved' and excluded.review_status = 'pending' and public.content_questions.data = excluded.data then public.content_questions.reviewed_at else excluded.reviewed_at end;`,
  ),
  'commit;',
  '',
];
writeFileSync(new URL('../supabase/seed.sql', import.meta.url), lines.join('\n'));
console.log(`seed.sql : ${collections.length} collections, ${questions.length} questions`);
