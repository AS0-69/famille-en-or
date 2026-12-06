/**
 * Partie complète en mode démo (sans Supabase) : un écran animateur et deux « téléphones »,
 * onglets d'un même navigateur. Usage : `npm run build && npm start`, puis
 *   node tests/e2e/demo-game.mjs [url] [dossier-captures]
 * Nécessite Playwright (npx playwright install chromium) ou Google Chrome.
 */
import { chromium } from 'playwright';

const BASE = process.argv[2] ?? 'http://localhost:3000';
const SHOTS = process.argv[3] ?? null;
const assert = (cond, msg) => {
  if (!cond) throw new Error('Échec : ' + msg);
  console.log('  ✓', msg);
};

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const context = await browser.newContext({ locale: 'fr-FR' });
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png` });

async function phone(pin, name) {
  const p = await context.newPage();
  await p.setViewportSize({ width: 390, height: 780 });
  await p.goto(`${BASE}/jouer/${pin}`);
  await p.getByPlaceholder('Ex. : Yasmine').fill(name);
  await p.getByRole('button', { name: 'C’est parti !' }).click();
  await p.getByTestId('player-lobby').waitFor();
  return p;
}

async function createRoom(host, mode) {
  await host.goto(`${BASE}/animer`);
  await host.getByText(mode === 'classic' ? 'Quiz classique' : 'Une famille en or', { exact: true }).click();
  if (mode === 'classic') {
    await host.getByText('Culture générale', { exact: false }).first().click();
    await host.locator('select').first().selectOption('5');
  } else {
    await host.locator('select').first().selectOption('3');
  }
  await shot(host, `${mode}-01-setup`);
  await host.getByRole('button', { name: 'Créer la partie' }).click();
  const pin = (await host.getByTestId('room-pin').textContent()).trim();
  assert(/^\d{6}$/.test(pin), `${mode} : salon créé avec le PIN ${pin}`);
  return pin;
}

/* ------------------------------ Quiz classique ------------------------------ */
console.log('Quiz classique');
const host = await context.newPage();
await host.setViewportSize({ width: 1440, height: 810 });
const pin = await createRoom(host, 'classic');

const amina = await phone(pin, 'Amina');
const bilal = await phone(pin, 'Bilal');
await shot(amina, 'classic-02-phone-lobby');

// Pseudo déjà pris → refus
const dup = await context.newPage();
await dup.goto(`${BASE}/jouer/${pin}`);
await dup.getByPlaceholder('Ex. : Yasmine').fill('amina');
await dup.getByRole('button', { name: 'C’est parti !' }).click();
await dup.getByText('Ce pseudo est déjà pris dans cette partie.').waitFor();
assert(true, 'pseudo en double refusé');
await dup.close();

await host.getByText('2 joueurs').waitFor();
await shot(host, 'classic-03-host-lobby');
assert(true, 'les deux joueurs apparaissent dans le lobby');

await host.getByRole('button', { name: 'Lancer la partie' }).click();
await amina.getByTestId('choice-0').waitFor({ timeout: 8000 });
await shot(host, 'classic-04-host-question');
await shot(amina, 'classic-05-phone-choices');

// Lit la bonne réponse depuis la fiche (onglet animateur), pour tester les points.
const prompt = (await host.getByTestId('question-prompt').textContent()).trim();
const choices = await amina.locator('[data-testid^="choice-"]').allTextContents();
const answers = { 'Quelle est la capitale du Maroc ?': 'Rabat', 'Quel est le plus grand océan du monde ?': 'Pacifique', 'Combien de côtés a un hexagone ?': '6', 'Quelle planète surnomme-t-on la planète rouge ?': 'Mars', 'Dans quelle ville se trouve la mosquée Sultan Ahmet, dite « Mosquée bleue » ?': 'Istanbul' };
const good = choices.findIndex(c => c.includes(answers[prompt]));
assert(good >= 0, `bonne réponse trouvée pour « ${prompt} »`);
await amina.getByTestId(`choice-${good}`).click();
await amina.getByText('Réponse envoyée').waitFor();
await host.getByTestId('answered-count').filter({ hasText: '1 / 2' }).waitFor();
assert(true, 'compteur de réponses à jour sur l’écran');
await bilal.getByTestId(`choice-${(good + 1) % choices.length}`).click();

await amina.getByTestId('player-result').waitFor({ timeout: 5000 });
await shot(host, 'classic-06-host-reveal');
await shot(amina, 'classic-07-phone-correct');
await shot(bilal, 'classic-08-phone-wrong');
assert((await amina.getByTestId('player-result').textContent()).includes('Bonne réponse'), 'Amina : bonne réponse');
assert((await bilal.getByTestId('player-result').textContent()).includes('Raté'), 'Bilal : mauvaise réponse');
const score = Number((await amina.getByTestId('my-score').textContent()).replace(/\D/g, ''));
assert(score > 500 && score <= 1000, `points selon la rapidité (${score})`);

// Pause prière
await host.keyboard.press('p');
await amina.getByText('La partie reprend dans un instant.').waitFor();
await shot(amina, 'classic-09-phone-pause');
await host.keyboard.press('p');
assert(true, 'pause et reprise propagées aux téléphones');

await host.getByRole('button', { name: /Classement/ }).click();
await host.getByText('Classement après 1 question').waitFor();
await shot(host, 'classic-10-host-leaderboard');
await host.getByRole('button', { name: 'Terminer' }).click({ trial: true });
host.once('dialog', d => d.accept());
await host.getByRole('button', { name: 'Terminer' }).click();
await host.getByText('Podium').first().waitFor();
await shot(host, 'classic-11-host-podium');
await amina.getByText('1er sur 2').waitFor();
assert(true, 'podium affiché, rang final sur le téléphone');

// Reprise après rechargement de l'écran hôte
await host.reload();
await host.getByText('Podium').first().waitFor();
assert(true, 'l’écran hôte reprend la partie après rechargement');
await Promise.all([amina.close(), bilal.close()]);

/* ------------------------------ Famille en or ------------------------------ */
console.log('Famille en or');
const pin2 = await createRoom(host, 'family-feud');
const p1 = await phone(pin2, 'Yasmine');
const p2 = await phone(pin2, 'Omar');
await host.getByText('2 joueurs').waitFor();
await shot(host, 'ff-01-host-lobby');
await shot(p2, 'ff-02-phone-lobby');
await host.getByRole('button', { name: 'Lancer la partie' }).click();
await p1.getByTestId('buzz').waitFor();
await shot(p1, 'ff-03-phone-buzz');
await p2.getByTestId('buzz').click();
await p2.getByTestId('guess-input').waitFor();
await host.getByTestId('ff-status').filter({ hasText: 'Omar a buzzé' }).waitFor();
await shot(host, 'ff-04-host-faceoff');
await p2.getByTestId('guess-input').fill('zzzz');
await p2.getByRole('button', { name: 'Envoyer' }).click();
// mauvaise réponse au face-à-face → la main passe à l’équipe de Yasmine
await p1.getByTestId('guess-input').waitFor();
assert(true, 'face-à-face raté : la main passe à l’autre équipe');
// L’animateur valide la réponse n° 1 à l’oral (touche 1)
await host.keyboard.press('1');
await host.getByTestId('slot-0').filter({ hasNotText: /^1$/ }).waitFor();
assert(!/^\s*1\s*$/.test(await host.getByTestId('slot-0').textContent()), 'validation orale par l’animateur (touche 1)');
await p1.getByTestId('guess-input').fill('qsdfgh');
await p1.getByRole('button', { name: 'Envoyer' }).click();
await host.getByTestId('strikes').locator('.bg-ans-3').first().waitFor();
await shot(host, 'ff-05-host-board');
await shot(p1, 'ff-06-phone-play');
await host.keyboard.press('x');
await host.keyboard.press('x');
await host.getByTestId('ff-status').filter({ hasText: 'Vol' }).waitFor();
await p2.getByTestId('guess-input').waitFor();
await shot(p2, 'ff-07-phone-steal');
assert(true, 'trois erreurs : vol proposé à l’équipe adverse');
await p2.getByTestId('guess-input').fill('wxcvbn');
await p2.getByRole('button', { name: 'Envoyer' }).click();
await host.getByTestId('ff-status').filter({ hasText: 'remporte' }).waitFor();
await shot(host, 'ff-08-host-round-end');
const scores = [await host.getByTestId('team-score-0').textContent(), await host.getByTestId('team-score-1').textContent()].map(Number);
assert(scores.some(s => s > 0), `vol raté : l’équipe en main marque (${scores.join(' – ')})`);

await browser.close();
console.log('\nPartie de démonstration complète : OK');
