import 'server-only';
import { z } from 'zod';

const difficulty = z.enum(['facile', 'moyen', 'difficile']);
export const SelectionSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('classic'), categories: z.array(z.string().max(40)).max(20), difficulty, count: z.number().int().min(1).max(50), format: z.enum(['standard', 'rapide', 'mort-subite', 'buzzer', 'indices', 'mixte', 'vrai-faux', 'qui-suis-je']) }),
  z.object({ mode: z.literal('family-feud'), categories: z.array(z.string().max(40)).max(20), difficulty, rounds: z.number().int().min(1).max(30) }),
]);
