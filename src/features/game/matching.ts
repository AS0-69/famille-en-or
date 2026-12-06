/**
 * Correspondance des réponses libres (mode Famille en or).
 * Porté depuis la v2 (`public/legacy/assets/js/game.js`) : normalisation,
 * variantes et tolérance aux fautes de frappe (distance de Levenshtein).
 */
import type { SurveyAnswer } from '@/features/content/types';

const STOP_WORDS = new Set(['le', 'la', 'les', 'l', 'un', 'une', 'des', 'du', 'de', 'd', 'au', 'aux', 'en']);

/** Minuscules, sans accents ni ponctuation, sans articles initiaux ni formules de respect (« (AS) », « ﷺ »). */
export function normalizeText(text: string): string {
  const words = text
    .replace(/\([^)]*\)/g, ' ')
    .replace(/ﷺ/g, ' ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’'`´]/g, ' ')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/-/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  while (words.length > 1 && STOP_WORDS.has(words[0])) words.shift();
  return words.join('');
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return prev[b.length];
}

/** Fautes tolérées selon la longueur du mot attendu (comme la v2, plus strict sur les mots très courts). */
export function allowedDistance(expected: string): number {
  if (expected.length <= 3) return 0;
  if (expected.length <= 5) return 1;
  return 2;
}

export function textsMatch(guess: string, answer: string, variants: string[] = []): boolean {
  const g = normalizeText(guess);
  if (!g) return false;
  for (const candidate of [answer, ...variants]) {
    const c = normalizeText(candidate);
    if (!c) continue;
    if (g === c) return true;
    if (levenshtein(g, c) <= allowedDistance(c)) return true;
  }
  return false;
}

/**
 * Renvoie l'index de la réponse trouvée parmi celles encore cachées, ou -1.
 * Si plusieurs réponses correspondent, la correspondance exacte gagne, puis la plus proche.
 */
export function findAnswer(guess: string, answers: SurveyAnswer[], revealed: boolean[] = []): number {
  const g = normalizeText(guess);
  if (!g) return -1;
  let best = -1;
  let bestScore = Infinity;
  answers.forEach((a, i) => {
    if (revealed[i]) return;
    for (const candidate of [a.text, ...(a.variants ?? [])]) {
      const c = normalizeText(candidate);
      if (!c) continue;
      const d = g === c ? 0 : levenshtein(g, c);
      if (d <= allowedDistance(c) && d < bestScore) {
        best = i;
        bestScore = d;
      }
    }
  });
  return best;
}
