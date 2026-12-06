import { describe, expect, it } from 'vitest';
import { checkNickname } from '@/features/game/nickname';

describe('checkNickname', () => {
  it.each(['Youssef', 'Mohamed', 'Abdallah', 'Nabil', 'Dominique', 'Computer', 'Ali_69', 'Ilyès B.'])('accepte %s', name => {
    expect(checkNickname(name).ok).toBe(true);
  });
  it.each(['Putain', 'salope42', 's4l0pe', 'FDP', 'zeb', 'nique ta', 'x'])('refuse %s', name => {
    expect(checkNickname(name).ok).toBe(false);
  });
  it('coupe les espaces superflus', () => {
    expect(checkNickname('  Sara   K ')).toEqual({ ok: true, value: 'Sara K' });
  });
});

describe('avatars', () => {
  it('la base accepte exactement les mêmes avatars que le jeu', async () => {
    const { AVATARS } = await import('@/features/game/nickname');
    const { SCHEMA_SQL } = await import('@/server/schema');
    expect(SCHEMA_SQL).toContain(`array[${AVATARS.map(a => `'${a}'`).join(',')}]`);
  });
  it('chaque avatar a son dessin', async () => {
    const { AVATARS } = await import('@/features/game/nickname');
    const { AVATAR_ART } = await import('@/components/avatars');
    expect(Object.keys(AVATAR_ART).sort()).toEqual([...AVATARS].sort());
  });
});
