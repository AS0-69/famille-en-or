import { describe, expect, it } from 'vitest';
import { checkNickname } from '@/features/game/nickname';

describe('checkNickname', () => {
  it.each(['Yasmine', 'Mohamed', 'Abdallah', 'Nabil', 'Dominique', 'Computer', 'Ali_69', 'Inès B.'])('accepte %s', name => {
    expect(checkNickname(name).ok).toBe(true);
  });
  it.each(['Putain', 'salope42', 's4l0pe', 'FDP', 'zeb', 'nique ta', 'x'])('refuse %s', name => {
    expect(checkNickname(name).ok).toBe(false);
  });
  it('coupe les espaces superflus', () => {
    expect(checkNickname('  Sara   K ')).toEqual({ ok: true, value: 'Sara K' });
  });
});
