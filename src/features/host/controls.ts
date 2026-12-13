import type { HostCommand, PublicState } from '@/features/game/types';

/** Action principale du moment, la même sur l'écran de la salle et sur la télécommande. */
export interface MainAction {
  label: string;
  command: HostCommand;
  key: string;
}

export function mainAction(pub: PublicState): MainAction | null {
  if (pub.phase === 'lobby') return { label: 'Lancer la partie', command: { type: 'start' }, key: 'Espace' };
  if (pub.phase === 'podium') return null;
  if (pub.mode === 'classic' && pub.classic) {
    const c = pub.classic;
    if (pub.phase === 'intro') return { label: 'Afficher les réponses', command: { type: 'next' }, key: 'Espace' };
    if (pub.phase === 'open' && c.variant === 'qui-suis-je' && !c.buzz.current && (c.question?.clues.length ?? 0) < (c.question?.clueCount ?? 0)) return { label: 'Indice suivant', command: { type: 'next-clue' }, key: 'Espace' };
    if (pub.phase === 'open') return { label: 'Révéler la réponse', command: { type: 'reveal' }, key: 'Espace' };
    if (pub.phase === 'reveal') return { label: 'Voir le classement', command: { type: 'next' }, key: 'Espace' };
    if (pub.phase === 'leaderboard') return { label: c.index + 1 < c.total ? 'Question suivante' : 'Voir le podium', command: { type: 'next' }, key: 'Espace' };
    return null;
  }
  const f = pub.family;
  if (!f) return null;
  if (pub.phase === 'ff-faceoff' && !f.buzzOpen && !f.buzzWinner) return { label: 'Ouvrir les buzzers', command: { type: 'ff-open-buzzers' }, key: 'B' };
  if (pub.phase === 'ff-round-end') return { label: f.index + 1 < f.total ? 'Manche suivante' : 'Voir le podium', command: { type: 'next' }, key: 'Espace' };
  return null;
}

/** L'animateur peut-il valider une réponse au tableau ou marquer une erreur ? */
export function canJudge(pub: PublicState): boolean {
  const f = pub.family;
  if (!f) return false;
  if (pub.phase === 'ff-faceoff') return f.buzzWinner !== null;
  if (pub.phase === 'ff-play') return f.control !== null;
  if (pub.phase === 'ff-steal') return f.stealTeam !== null;
  return false;
}

/** Consigne pour l'animateur : ce qui se passe et ce qu'il doit faire. */
export function hostHint(pub: PublicState): string {
  const team = (t: number | null | undefined) => (t === null || t === undefined ? '' : (pub.teams[t]?.name ?? ''));
  const player = (id: string | null) => pub.players.find(p => p.id === id);
  if (pub.phase === 'lobby') return 'Attendez que tout le monde soit entré, puis lancez la partie.';
  if (pub.phase === 'podium') return 'Partie terminée.';
  if (pub.mode === 'classic' && pub.classic) {
    const c = pub.classic;
    if (pub.phase === 'intro') return 'Lisez la question à voix haute. Les réponses s’affichent automatiquement.';
    if (pub.phase === 'open') {
      if (c.variant === 'buzzer') return c.buzz.current ? `${player(c.buzz.current)?.nickname ?? 'Un joueur'} répond sur son téléphone.` : 'Buzzers ouverts : le premier qui appuie répond seul.';
      if (c.variant === 'qui-suis-je') return c.buzz.current ? `${player(c.buzz.current)?.nickname ?? 'Un joueur'} choisit sa réponse sur son téléphone.` : 'Lisez l’indice à voix haute. « Indice suivant » quand la salle sèche ; le premier qui buzze répond.';
      if (c.variant === 'vrai-faux') return 'Lisez l’affirmation à voix haute. Les joueurs répondent vrai ou faux sur leur téléphone.';
      return 'Les joueurs répondent sur leur téléphone. La réponse se révèle à la fin du temps.';
    }
    if (pub.phase === 'reveal') return 'Commentez la réponse, puis affichez le classement.';
    return 'Classement provisoire.';
  }
  const f = pub.family!;
  if (pub.phase === 'ff-faceoff') {
    if (f.buzzWinner) {
      const p = player(f.buzzWinner);
      return `${p?.nickname ?? 'Un joueur'} (${team(p?.team)}) répond à l’oral. Si la réponse est au tableau, cliquez-la. Sinon : Erreur.`;
    }
    if (f.buzzOpen) return f.faceoffTried.length ? 'Raté. Les buzzers sont rouverts pour les autres équipes.' : 'Buzzers ouverts : le premier qui appuie a la parole.';
    return 'Lisez la question, puis ouvrez les buzzers. Vous pouvez aussi donner la main à une équipe en cliquant son score.';
  }
  if (pub.phase === 'ff-play') return `${team(f.control)} a la main. Validez chaque bonne réponse au tableau, ou marquez une erreur.`;
  if (pub.phase === 'ff-steal') {
    if (f.stealTeam === null) return 'Vol : la première équipe qui buzze peut proposer une seule réponse.';
    return `Vol : ${team(f.stealTeam)} propose une seule réponse. Bonne réponse : elle vole la cagnotte. Sinon : Erreur.`;
  }
  return f.roundWinner !== null ? `${team(f.roundWinner)} remporte ${f.roundPoints} points.` : '';
}
