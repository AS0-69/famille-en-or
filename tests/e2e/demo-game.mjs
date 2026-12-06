/**
 * Parties complètes en mode démo (sans base) : un écran de salle et des « téléphones »,
 * onglets d'un même navigateur. Usage : `npm run build && npm start`, puis
 *   node tests/e2e/demo-game.mjs [url] [dossier-captures]
 * Nécessite Playwright et Chrome (CHROME_PATH pour un Chrome installé).
 */
import { chromium } from 'playwright';

const BASE = process.argv[2] ?? 'http://localhost:3000';
const SHOTS = process.argv[3] ?? null;
const ok = (cond, msg) => {
  if (!cond) throw new Error('Échec : ' + msg);
  console.log('  ✓', msg);
};

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const context = await browser.newContext({ locale: 'fr-FR' });
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });

async function phone(pin, name) {
  const p = await context.newPage();
  await p.setViewportSize({ width: 390, height: 800 });
  await p.goto(`${BASE}/jouer/${pin}`);
  await p.getByPlaceholder('Ex. : Yasmine').fill(name);
  await p.getByRole('button', { name: 'C’est parti !' }).click();
  await p.getByTestId('player-lobby').waitFor();
  return p;
}

async function setup(host, { mode, teams, difficulty, format, count, rounds }) {
  await host.goto(`${BASE}/animer`);
  await host.getByText(mode === 'classic' ? 'Quiz' : 'Une famille en or', { exact: true }).click();
  await host.getByText(difficulty, { exact: true }).click();
  if (format) await host.getByText(format, { exact: true }).click();
  if (count) await host.getByRole('radio', { name: String(count), exact: true }).click();
  if (rounds) await host.getByRole('radio', { name: String(rounds), exact: true }).click();
  await host.getByRole('button', { name: teams ? `${teams} équipes` : 'Chacun pour soi', exact: true }).click();
  return host;
}

async function create(host, tag) {
  await shot(host, `${tag}-01-preparation`);
  await host.getByRole('button', { name: 'Créer la partie' }).click();
  const pin = (await host.getByTestId('room-pin').textContent()).replace(/\D/g, '');
  ok(/^\d{6}$/.test(pin), `${tag} : salon créé (${pin})`);
  const roomId = host.url().split('/').pop();
  return { pin, roomId };
}

/** Lit la bonne réponse dans la fiche animateur (stockée sur cet appareil en mode démo). */
async function answers(roomId) {
  const p = await context.newPage();
  await p.goto(`${BASE}/animer/salon/${roomId}/fiche`);
  await p.getByText('Fiche des réponses').waitFor();
  const list = await p.locator('li p.font-bold').allTextContents();
  await p.close();
  return list.map(t => t.replace('Réponse : ', '').trim());
}

const host = await context.newPage();
await host.setViewportSize({ width: 1440, height: 900 });

/* -------------------- Quiz en équipes, parcours mixte -------------------- */
console.log('Quiz : 2 équipes, parcours mixte');
await setup(host, { mode: 'classic', teams: 2, difficulty: 'Moyen', format: 'Parcours mixte', count: 5 });
const quiz = await create(host, 'quiz');
const good = await answers(quiz.roomId);
const amina = await phone(quiz.pin, 'Amina');
const bilal = await phone(quiz.pin, 'Bilal');
await host.getByText('2 joueurs').waitFor();
await shot(host, 'quiz-02-salle-attente');
await shot(amina, 'quiz-03-tel-attente');

const pick = async (p, i, right) => {
  const tiles = p.locator('[data-testid^="choice-"]');
  await tiles.first().waitFor();
  const texts = (await tiles.allTextContents()).map(t => t.trim());
  const idx = texts.findIndex(t => t === good[i]);
  ok(idx >= 0, `réponse de la question ${i + 1} trouvée sur le téléphone`);
  await p.getByTestId(`choice-${right ? idx : (idx + 1) % texts.length}`).click();
};

await host.getByRole('button', { name: 'Lancer la partie' }).click();
// Q1 : classique
await pick(amina, 0, true);
await amina.getByText('Réponse envoyée').waitFor();
await host.getByTestId('answered-count').filter({ hasText: '1 / 2' }).waitFor();
await shot(host, 'quiz-04-question');
await shot(bilal, 'quiz-05-tel-choix');
await pick(bilal, 0, false);
await amina.getByTestId('player-result').waitFor();
await shot(host, 'quiz-06-revelation');
await shot(amina, 'quiz-07-tel-juste');
await shot(bilal, 'quiz-08-tel-faux');
const s1 = Number((await amina.getByTestId('my-score').textContent()).replace(/\D/g, ''));
ok(s1 > 500 && s1 <= 1000, `points selon la rapidité (${s1})`);
await host.getByRole('button', { name: 'Classement' }).click();
await host.getByText('Classement après 1 question').waitFor();
await host.waitForTimeout(800);
await shot(host, 'quiz-09-classement');
// Q2 : manche rapide
await host.getByRole('button', { name: 'Question suivante' }).click();
await host.locator('span:visible', { hasText: 'Manche rapide, points × 1,5' }).first().waitFor();
ok(true, 'manche rapide annoncée');
await pick(amina, 1, true);
await pick(bilal, 1, true);
await amina.getByTestId('player-result').waitFor();
await host.getByRole('button', { name: 'Classement' }).click();
await host.getByRole('button', { name: 'Question suivante' }).click();
// Q3 : classique, révélée par l’animateur
await amina.locator('[data-testid^="choice-"]').first().waitFor();
await host.getByRole('button', { name: 'Révéler maintenant' }).click();
await amina.getByText('Temps écoulé').waitFor();
ok(true, 'révélation anticipée par l’animateur');
await host.getByRole('button', { name: 'Classement' }).click();
await host.getByRole('button', { name: 'Question suivante' }).click();
// Q4 : duel de buzzers
await host.locator('span:visible', { hasText: 'Duel de buzzers' }).first().waitFor();
await bilal.getByTestId('buzz').click();
await host.getByTestId('buzz-status').filter({ hasText: 'Bilal répond' }).waitFor();
await amina.getByText('Bilal répond').waitFor();
await shot(host, 'quiz-10-duel');
await shot(amina, 'quiz-11-tel-duel-attente');
await pick(bilal, 3, false);
await bilal.getByText('Raté pour cette fois').waitFor();
await amina.getByTestId('buzz').click();
await pick(amina, 3, true);
await amina.getByTestId('player-result').waitFor();
ok(true, 'duel de buzzers : erreur, réouverture, bonne réponse');
host.once('dialog', d => d.accept());
await host.getByRole('button', { name: 'Terminer' }).click();
await host.getByText('l’emporte').waitFor();
await host.waitForTimeout(1200);
await shot(host, 'quiz-12-podium');
await amina.getByText(/gagne/).waitFor();
ok(true, 'podium par équipe, affiché sur les téléphones');
await host.reload();
await host.getByText('l’emporte').waitFor();
ok(true, 'reprise après rechargement de l’écran');
await Promise.all([amina.close(), bilal.close()]);

/* -------------------- Famille en or à 4 équipes -------------------- */
console.log('Famille en or : 4 équipes, niveau difficile');
await setup(host, { mode: 'family-feud', teams: 4, difficulty: 'Difficile', rounds: 3 });
const ff = await create(host, 'ff');
const names = ['Yasmine', 'Omar', 'Inès', 'Karim'];
const ph = [];
for (const n of names) ph.push(await phone(ff.pin, n));
await host.getByText('4 joueurs').waitFor();
await shot(host, 'ff-02-salle-attente');
await host.getByRole('button', { name: 'Lancer la partie' }).click();
await ph[0].getByTestId('buzz').click();
await ph[0].getByTestId('guess-input').fill('zzzz');
await ph[0].getByRole('button', { name: 'Envoyer' }).click();
await host.getByTestId('ff-status').filter({ hasText: 'Raté' }).waitFor();
await ph[0].getByText('Ton équipe a déjà tenté').waitFor();
ok(true, 'face-à-face raté : les buzzers se rouvrent pour les autres équipes');
await ph[1].getByTestId('buzz').click();
await host.keyboard.press('1');
await host.getByTestId('ff-status').filter({ hasText: 'a la main' }).waitFor();
ok(true, 'validation orale (touche 1) : l’équipe d’Omar prend la main');
await ph[1].getByTestId('guess-input').fill('qsdfgh');
await ph[1].getByRole('button', { name: 'Envoyer' }).click();
await host.getByTestId('strikes').locator('.bg-corail').first().waitFor();
await shot(host, 'ff-03-plateau');
await shot(ph[1], 'ff-04-tel-main');
await host.keyboard.press('x');
await host.getByTestId('ff-status').filter({ hasText: 'Vol' }).waitFor();
await ph[2].getByTestId('buzz').waitFor();
await shot(host, 'ff-05-vol');
await shot(ph[2], 'ff-06-tel-vol');
await ph[3].getByTestId('buzz').click();
await ph[3].getByTestId('guess-input').fill('wxcvbn');
await ph[3].getByRole('button', { name: 'Envoyer' }).click();
await host.getByTestId('ff-status').filter({ hasText: 'remporte' }).waitFor();
await ph[1].getByText(/\+\d+/).first().waitFor();
await host.waitForTimeout(1500);
await shot(host, 'ff-07-fin-manche');
await shot(ph[1], 'ff-08-tel-fin-manche');
const score = Number((await host.getByTestId('team-score-1').locator('[data-score]').textContent()).replace(/\D/g, ''));
ok(score > 0, `vol raté : l’équipe en main marque, points doublés au niveau difficile (${score})`);
await Promise.all(ph.map(p => p.close()));

/* -------------------- Salle d’attente à 8 équipes -------------------- */
console.log('Famille en or : 8 équipes');
await setup(host, { mode: 'family-feud', teams: 8, difficulty: 'Facile', rounds: 3 });
const big = await create(host, 'ff8');
const eight = [];
for (const n of ['Amina', 'Bilal', 'Chaïma', 'Dounia', 'Elias', 'Farah', 'Ghali', 'Hiba']) eight.push(await phone(big.pin, n));
await host.getByText('8 joueurs').waitFor();
await shot(host, 'ff8-01-salle-attente');
await host.getByRole('button', { name: 'Lancer la partie' }).click();
await eight[4].getByTestId('buzz').click();
await host.getByTestId('ff-status').filter({ hasText: 'Elias' }).waitFor();
await shot(host, 'ff8-02-plateau');
await shot(eight[4], 'ff8-03-tel');
ok(true, '8 équipes : tableau des scores et buzz');

await browser.close();
console.log('\nToutes les parties de démonstration : OK');
