/**
 * Parties complètes en mode démo (sans base) : un écran de salle, une télécommande et des « téléphones »,
 * onglets d'un même navigateur. Usage : `npm run build && npm start`, puis
 *   node tests/e2e/demo-game.mjs [url] [dossier-captures]
 * Nécessite Playwright et Chrome (CHROME_PATH pour un Chrome installé).
 */
import { chromium } from 'playwright';

const BASE = process.argv[2] ?? 'http://localhost:3000';
const AVATAR_IDS = ['lanterne', 'croissant', 'coupole', 'minaret', 'palmier', 'tulipe', 'grenade', 'olivier', 'the', 'dallah', 'boussole', 'montagne'];
const errors = [];
const SHOTS = process.argv[3] ?? null;
const ok = (cond, msg) => {
  if (!cond) throw new Error('Échec : ' + msg);
  console.log('  ✓', msg);
};

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const context = await browser.newContext({ locale: 'fr-FR' });
const shot = async (page, name) => {
  if (!SHOTS) return;
  await page.bringToFront();
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

async function phone(pin, name) {
  const p = await context.newPage();
  await p.setViewportSize({ width: 390, height: 800 });
  await p.goto(`${BASE}/jouer/${pin}`);
  await p.getByPlaceholder('Ex. : Hamza').fill(name);
  await p.getByTestId(`avatar-${AVATAR_IDS[name.length % AVATAR_IDS.length]}`).click();
  await p.getByRole('button', { name: 'Entrer dans la partie' }).click();
  await p.getByTestId('player-lobby').waitFor();
  return p;
}

async function setup(host, { mode, teams, difficulty, format, length }) {
  await host.goto(`${BASE}/animer`);
  await host.getByTestId(`mode-${mode}`).click();
  await host.getByTestId('difficulty').getByRole('radio', { name: difficulty, exact: true }).click();
  if (format) await host.getByTestId('format').getByRole('radio', { name: format, exact: true }).click();
  await host.getByTestId('length').getByRole('radio', { name: String(length), exact: true }).click();
  await host.getByTestId('teams').getByRole('radio', { name: teams ? String(teams) : 'Chacun pour soi', exact: true }).click();
}

async function create(host, tag) {
  await shot(host, `${tag}-01-preparation`);
  await host.getByTestId('launch').click();
  await host.getByTestId('room-pin').waitFor();
  const pin = (await host.getByTestId('room-pin').textContent()).replace(/\D/g, '');
  ok(/^\d{6}$/.test(pin), `${tag} : partie créée (${pin})`);
  const roomId = host.url().split('/').pop();
  return { pin, roomId };
}

/** Bonnes réponses, lues dans la sauvegarde de l'écran (mode démo : même navigateur). */
async function answers(host, roomId) {
  const snap = await host.evaluate(id => JSON.parse(localStorage.getItem(`cimg-quiz:room:${id}`)), roomId);
  return snap.questions.map(q => q.choices[q.correct]);
}

const main = host => host.getByTestId('main-action');
const host = await context.newPage();
await host.setViewportSize({ width: 1440, height: 900 });
context.on('page', p => {
  p.on('pageerror', e => errors.push(`${p.url()} : ${e.message}`));
  p.on('console', m => m.type() === 'error' && errors.push(`${p.url()} : ${m.text()}`));
});
host.on('pageerror', e => errors.push(`hôte : ${e.message}`));
host.on('console', m => m.type() === 'error' && errors.push(`hôte : ${m.text()}`));

await host.goto(BASE);
await host.getByLabel('Code de la partie, 6 chiffres').pressSequentially('12a34567');
ok((await host.getByLabel('Code de la partie, 6 chiffres').inputValue()) === '123456', 'accueil : champ de code numérique');
await shot(host, 'accueil');

/* -------------------- Quiz en équipes, parcours mixte -------------------- */
console.log('Quiz : 2 équipes, parcours mixte');
await setup(host, { mode: 'classic', teams: 2, difficulty: 'Moyen', format: 'Parcours mixte', length: 5 });
ok(/1\s000 points/.test(await host.getByTestId('scoring').textContent()), 'barème affiché selon le niveau');
const quiz = await create(host, 'quiz');
const good = await answers(host, quiz.roomId);
const anas = await phone(quiz.pin, 'Anas');
const bilal = await phone(quiz.pin, 'Bilal');
await host.getByText('2 joueurs dans la salle').waitFor();
await shot(host, 'quiz-02-salle-attente');
await shot(anas, 'quiz-03-tel-attente');

const pick = async (p, i, right) => {
  const tiles = p.locator('[data-testid^="choice-"]');
  await tiles.first().waitFor();
  const texts = (await tiles.allTextContents()).map(t => t.trim());
  const idx = texts.findIndex(t => t === good[i]);
  ok(idx >= 0, `réponse de la question ${i + 1} trouvée sur le téléphone`);
  await p.getByTestId(`choice-${right ? idx : (idx + 1) % texts.length}`).click();
};

await main(host).click();
// Q1 : classique
await pick(anas, 0, true);
await anas.getByText('Réponse envoyée').waitFor();
await host.getByTestId('answered-count').filter({ hasText: '1 / 2' }).waitFor();
await shot(host, 'quiz-04-question');
await shot(bilal, 'quiz-05-tel-choix');
await pick(bilal, 0, false);
await anas.getByTestId('player-result').waitFor();
await shot(host, 'quiz-06-revelation');
await shot(anas, 'quiz-07-tel-juste');
await shot(bilal, 'quiz-08-tel-faux');
const s1 = Number((await anas.getByTestId('my-score').textContent()).replace(/\D/g, ''));
ok(s1 >= 500 && s1 <= 1000, `points selon la rapidité, entre 500 et 1 000 (${s1})`);
ok(/Répondu en \d/.test(await anas.getByTestId('player-result').textContent()), 'temps de réponse affiché sur le téléphone');
await main(host).filter({ hasText: 'Voir le classement' }).click();
await host.getByText('Classement après 1 question').waitFor();
await shot(host, 'quiz-09-classement');
// Q2 : manche rapide
await main(host).filter({ hasText: 'Question suivante' }).click();
await host.locator('span:visible', { hasText: 'Manche rapide : points × 1,5' }).first().waitFor();
ok(true, 'manche rapide annoncée');
await pick(anas, 1, true);
await pick(bilal, 1, true);
await anas.getByTestId('player-result').waitFor();
await main(host).filter({ hasText: 'Voir le classement' }).click();
await main(host).filter({ hasText: 'Question suivante' }).click();
// Q3 : classique, révélée par l’animateur depuis la télécommande
const remote = await context.newPage();
await remote.setViewportSize({ width: 390, height: 844 });
await remote.goto(`${BASE}/animer/salon/${quiz.roomId}/telecommande`);
await anas.locator('[data-testid^="choice-"]').first().waitFor();
await remote.getByText(`Réponse : ${good[2]}`).waitFor();
await shot(remote, 'quiz-10-telecommande');
await remote.getByTestId('remote-main').filter({ hasText: 'Révéler la réponse' }).click();
await anas.getByText('Temps écoulé').waitFor();
ok(true, 'télécommande : réponse attendue affichée, révélation anticipée');
await remote.getByTestId('remote-main').filter({ hasText: 'Voir le classement' }).click();
await remote.getByTestId('remote-main').filter({ hasText: 'Question suivante' }).click();
// Q4 : duel de buzzers
await host.locator('span:visible', { hasText: 'Duel de buzzers' }).first().waitFor();
await bilal.getByTestId('buzz').click();
await host.getByTestId('buzz-status').filter({ hasText: 'Bilal répond' }).waitFor();
await anas.getByText('Bilal répond').waitFor();
await shot(host, 'quiz-11-duel');
await pick(bilal, 3, false);
await bilal.getByText('Raté pour cette fois').waitFor();
await anas.getByTestId('buzz').click();
await pick(anas, 3, true);
await anas.getByTestId('player-result').waitFor();
ok(true, 'duel de buzzers : erreur, réouverture, bonne réponse');
host.once('dialog', d => d.accept());
await host.getByRole('button', { name: 'Terminer' }).click();
await host.getByText('l’emporte').waitFor();
await host.waitForTimeout(1200);
await shot(host, 'quiz-12-podium');
await anas.getByText(/gagne/).waitFor();
ok(true, 'podium par équipe, affiché sur les téléphones');
await host.reload();
await host.getByText('l’emporte').waitFor();
ok(true, 'reprise après rechargement de l’écran');
await shot(anas, 'quiz-13-tel-fin');
await anas.getByTestId('back-home').click();
await anas.getByRole('heading', { name: 'Rejoindre une partie' }).waitFor();
ok(true, 'téléphone : bouton Retour à l’accueil');
await Promise.all([anas.close(), bilal.close(), remote.close()]);

/* -------------------- Nouvelle partie sans rechargement, thèmes multiples et questions perso -------------------- */
console.log('Nouvelle partie : thèmes multiples et questions personnalisées');
await host.getByRole('button', { name: 'Nouvelle partie' }).click();
await host.waitForURL(/\/animer$/);
await host.getByTestId('mode-classic').click();
await host.getByTestId('length').getByRole('radio', { name: '5', exact: true }).click();
await host.getByTestId('theme-islam').click();
await host.getByTestId('theme-sciences').click();
ok((await host.getByTestId('launch-summary').textContent()).includes('2 thèmes'), 'deux thèmes sélectionnés ensemble');
await host.getByTestId('theme-mine-edit').click();
const form = host.getByTestId('custom-form');
await host.getByTestId('custom-prompt').fill('En quelle ville se trouve la Mosquée Bleue de la CIMG ?');
await form.getByPlaceholder('Réponse 1', { exact: true }).fill('Lyon');
await form.getByPlaceholder('Réponse 2', { exact: true }).fill('Villefranche-sur-Saône');
await host.getByTestId('custom-correct-1').click();
await host.getByTestId('custom-save').click();
await host.getByTestId('custom-list').getByText('En quelle ville').waitFor();
await host.getByTestId('custom-list').getByText('En quelle ville').click();
ok((await host.getByTestId('custom-prompt').inputValue()).startsWith('En quelle ville'), 'éditeur : une question enregistrée se rouvre pour la modifier');
await form.getByPlaceholder(/Réponse 3/).fill('Mâcon');
await host.getByTestId('custom-save').click();
await host.getByText('Modifications enregistrées.').waitFor();
await shot(host, 'perso-01-editeur');
await host.getByRole('button', { name: 'Terminé' }).click();
ok((await host.getByTestId('launch-summary').textContent()).includes('1 question perso'), 'question personnalisée ajoutée à la sélection');
await shot(host, 'perso-02-preparation');
await host.getByTestId('launch').click();
await host.getByTestId('room-pin').waitFor();
ok(true, '« Nouvelle partie » enchaîne sans recharger la page');
const mix = await host.evaluate(id => JSON.parse(localStorage.getItem(`cimg-quiz:room:${id}`)), host.url().split('/').pop());
ok(mix.questions.length === 5, 'partie de 5 questions');
ok(mix.questions.some(q => q.category === 'perso'), 'la question personnalisée est dans la partie');
ok(mix.questions.filter(q => q.category !== 'perso').every(q => ['islam', 'sciences'].includes(q.category)), 'les autres questions viennent des deux thèmes choisis');
await host.goBack();
await host.getByTestId('launch').waitFor();
ok(await host.getByTestId('launch').isEnabled(), 'retour arrière : la préparation reste utilisable');

/* -------------------- Famille en or à 4 équipes -------------------- */
console.log('Famille en or : 4 équipes, niveau difficile');
await setup(host, { mode: 'family-feud', teams: 4, difficulty: 'Difficile', length: 3 });
const ff = await create(host, 'ff');
const names = ['Youssef', 'Omar', 'Ilyès', 'Karim'];
const ph = [];
for (const n of names) ph.push(await phone(ff.pin, n));
await host.getByText('4 joueurs dans la salle').waitFor();
await shot(host, 'ff-02-salle-attente');
await main(host).click();
await ph[0].getByTestId('buzz-closed').waitFor();
ok((await ph[0].getByTestId('buzz').count()) === 0, 'buzzers fermés tant que l’animateur ne les ouvre pas');
await shot(host, 'ff-03-plateau-ferme');
await main(host).filter({ hasText: 'Ouvrir les buzzers' }).click();
await ph[0].getByTestId('buzz').click();
await ph[0].getByTestId('my-turn').waitFor();
await shot(ph[0], 'ff-04-tel-a-toi');
await host.keyboard.press('x');
await host.getByTestId('ff-status').filter({ hasText: 'Raté' }).waitFor();
await ph[0].getByText('Ton équipe a déjà tenté').waitFor();
ok(true, 'face-à-face raté : les buzzers se rouvrent pour les autres équipes');
await ph[1].getByTestId('buzz').click();
await host.keyboard.press('1');
await host.getByTestId('ff-status').filter({ hasText: 'a la main' }).waitFor();
ok(true, 'validation orale (touche 1) : l’équipe d’Omar prend la main');
const tv = await context.newPage();
await tv.setViewportSize({ width: 390, height: 844 });
await tv.goto(`${BASE}/animer/salon/${ff.roomId}/telecommande`);
await tv.getByTestId('remote-answer-1').click();
await host.getByTestId('slot-1').filter({ hasNotText: /^2$/ }).waitFor();
const pot = Number((await host.getByTestId('pot').textContent()).replace(/\D/g, ''));
ok(pot > 0, `télécommande : réponse validée, cagnotte de ${pot} points`);
await shot(tv, 'ff-05-telecommande');
await tv.getByTestId('remote-strike').click();
await host.getByTestId('strikes').locator('.bg-rouge').first().waitFor();
await shot(host, 'ff-06-plateau');
await shot(ph[1], 'ff-07-tel-main');
await host.keyboard.press('x');
await host.getByTestId('ff-status').filter({ hasText: 'Vol' }).waitFor();
await ph[2].getByTestId('buzz').waitFor();
await shot(host, 'ff-08-vol');
await shot(ph[2], 'ff-09-tel-vol');
await ph[3].getByTestId('buzz').click();
await host.getByTestId('ff-status').filter({ hasText: 'une seule chance' }).waitFor();
await host.keyboard.press('x');
await host.getByTestId('ff-status').filter({ hasText: 'remporte' }).waitFor();
await ph[1].getByText(/\+\d+/).first().waitFor();
await host.waitForTimeout(1500);
await shot(host, 'ff-10-fin-manche');
await shot(ph[1], 'ff-11-tel-fin-manche');
const score = Number((await host.getByTestId('team-score-1').locator('[data-score]').textContent()).replace(/\D/g, ''));
ok(score === pot, `vol raté : l’équipe en main empoche exactement la cagnotte (${score})`);
await Promise.all([...ph.map(p => p.close()), tv.close()]);

/* -------------------- Salle d’attente à 8 équipes -------------------- */
console.log('Famille en or : 8 équipes');
await setup(host, { mode: 'family-feud', teams: 8, difficulty: 'Facile', length: 3 });
await shot(host, 'ff8-00-preparation');
const big = await create(host, 'ff8');
const eight = [];
for (const n of ['Anas', 'Bilal', 'Ismaïl', 'Driss', 'Elias', 'Farid', 'Ghali', 'Hicham']) eight.push(await phone(big.pin, n));
await host.getByText('8 joueurs dans la salle').waitFor();
await shot(host, 'ff8-01-salle-attente');
await main(host).click();
await host.keyboard.press('b');
await eight[4].getByTestId('buzz').click();
await host.getByTestId('ff-status').filter({ hasText: 'Elias' }).waitFor();
await shot(host, 'ff8-02-plateau');
await shot(eight[4], 'ff8-03-tel');
ok(true, '8 équipes : tableau des scores et buzz');

/* -------------------- Vrai ou faux -------------------- */
console.log('Vrai ou faux : chacun pour soi');
await setup(host, { mode: 'vrai-faux', teams: 0, difficulty: 'Moyen', length: 5 });
const vf = await create(host, 'vf');
const vfGood = await answers(host, vf.roomId);
const [p1, p2] = [await phone(vf.pin, 'Hamza'), await phone(vf.pin, 'Bilal')];
await main(host).click();
await p1.getByTestId('choice-0').waitFor();
ok((await p1.locator('[data-testid^="choice-"]').allTextContents()).map(t => t.trim()).join() === 'Vrai,Faux', 'téléphone : deux gros boutons Vrai / Faux');
await shot(p1, 'vf-01-tel');
await p1.getByTestId(`choice-${vfGood[0] === 'Vrai' ? 0 : 1}`).click();
await p2.getByTestId(`choice-${vfGood[0] === 'Vrai' ? 1 : 0}`).click();
await p1.getByTestId('player-result').waitFor();
await shot(host, 'vf-02-revelation');
ok((await p1.getByTestId('player-result').textContent()).includes('Bonne réponse'), 'bonne réponse comptée');
ok((await p2.getByTestId('player-result').textContent()).includes('Raté'), 'mauvaise réponse comptée');
await Promise.all([p1.close(), p2.close()]);

/* -------------------- Qui suis-je ? en équipes -------------------- */
console.log('Qui suis-je ? : 2 équipes');
await setup(host, { mode: 'qui-suis-je', teams: 2, difficulty: 'Moyen', length: 5 });
const qs = await create(host, 'qsj');
const snap = await host.evaluate(id => JSON.parse(localStorage.getItem(`cimg-quiz:room:${id}`)), qs.roomId);
const [w1, w2, w3] = [await phone(qs.pin, 'Hamza'), await phone(qs.pin, 'Bilal'), await phone(qs.pin, 'Youssef')];
await host.getByText('3 joueurs dans la salle').waitFor();
await main(host).click();
await host.getByTestId('who-panel').waitFor();
await w1.getByTestId('phone-clues').waitFor();
ok((await w1.locator('[data-testid^="choice-"]').count()) === 0, 'les propositions restent cachées tant que personne n’a buzzé');
await shot(host, 'qsj-01-indice');
await shot(w1, 'qsj-02-tel');
const q0 = snap.questions[0];
await w1.getByTestId('buzz').click();
await w1.getByTestId('choice-0').waitFor();
await host.getByTestId('who-panel').filter({ hasText: 'Hamza répond' }).waitFor();
await w1.getByTestId(`choice-${(q0.correct + 1) % q0.choices.length}`).click();
await w3.getByText('Ton équipe s’est trompée').waitFor();
ok(true, 'une erreur bloque toute l’équipe (Hamza et Youssef)');
await w2.getByTestId('buzz').click();
await w2.getByTestId(`choice-${q0.correct}`).click();
await w2.getByTestId('player-result').waitFor();
const won = Number((await w2.getByTestId('player-result').textContent()).match(/\+([\d\s\u202f]+)/)[1].replace(/\D/g, ''));
ok(won === 1000, `buzz au premier indice : barème plein (${won})`);
await shot(host, 'qsj-03-revelation');
await main(host).filter({ hasText: 'Voir le classement' }).click();
const teamScore = Number((await host.getByTestId('team-score-1').locator('[data-score]').textContent()).replace(/\D/g, ''));
ok(teamScore === won, 'score d’équipe = somme des points de ses joueurs');
await main(host).filter({ hasText: 'Question suivante' }).click();
await host.getByTestId('clue-1').filter({ hasText: 'Cliquer pour dévoiler' }).waitFor();
await host.getByTestId('clue-1').click();
await w1.getByTestId('phone-clues').locator('li', { hasText: '2.' }).waitFor();
ok(true, 'un clic sur l’indice suivant le dévoile tout de suite, aussi sur les téléphones');
await main(host).filter({ hasText: 'Indice suivant' }).click();
await w1.getByTestId('phone-clues').locator('li', { hasText: '3.' }).waitFor();
await shot(host, 'qsj-04-trois-indices');
ok(true, 'bouton « Indice suivant » (touche Espace)');
await Promise.all([w1.close(), w2.close(), w3.close()]);

await browser.close();
ok(errors.length === 0, `aucune erreur dans la console${errors.length ? ' : ' + errors.join(' | ') : ''}`);
console.log('\nToutes les parties de démonstration : OK');
