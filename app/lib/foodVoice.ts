import { inRange, LIMITS } from './nutrition';
import { readNumber, tokenizeVoice } from './voiceCommand';

export const FOOD_VOICE_HELP = 'Say “350 calories and 25 grams of protein”. Add “save” to log it.';
export const FOOD_VOICE_WORDS = ['calories', 'kilocalories', 'protein', 'grams', 'save', 'cancel'];

export type FoodVoiceCommand =
  | { kind: 'fill'; calories?: number; protein?: number; save: boolean }
  | { kind: 'save' }
  | { kind: 'cancel' }
  | { kind: 'unknown' };

const CALORIE_WORDS = new Set(['calorie', 'calories', 'kilocalorie', 'kilocalories', 'kcal']);
const PROTEIN_WORDS = new Set(['protein', 'gram', 'grams', 'g']);

function field(word: string | undefined) {
  if (word && CALORIE_WORDS.has(word)) return 'calories';
  if (word && PROTEIN_WORDS.has(word)) return 'protein';
  return undefined;
}

export function parseFoodVoice(text: string): FoodVoiceCommand {
  if (/(?:^|\s)[−-]\s*\d|\b(?:minus|negative)\b/i.test(text)) return { kind: 'unknown' };
  const tokens = tokenizeVoice(text.replace(/(\d),(?=\d{3}\b)/g, '$1'));
  const phrase = tokens.join(' ');
  if (/^(?:please )?(cancel|never mind|close)$/.test(phrase)) return { kind: 'cancel' };
  const save = /(?:^| )(save|log it)$/.test(phrase);
  if (/^(?:please )?(save|log it)$/.test(phrase)) return { kind: 'save' };

  const amounts: { calories?: number; protein?: number } = {};
  let usedUnitAt = -1;
  for (let i = 0; i < tokens.length;) {
    const number = readNumber(tokens, i);
    if (!number) {
      i++;
      continue;
    }
    const suffix = field(tokens[number.next]);
    const label = suffix ?? (usedUnitAt === i - 1 ? undefined : field(tokens[i - 1]));
    if (!label || amounts[label] !== undefined) return { kind: 'unknown' };
    const range = label === 'calories' ? LIMITS.foodCalories : LIMITS.foodProtein;
    if (!inRange(number.value, range)) return { kind: 'unknown' };
    amounts[label] = label === 'calories' ? Math.round(number.value) : Math.round(number.value * 10) / 10;
    if (suffix) usedUnitAt = number.next;
    i = number.next;
  }

  return amounts.calories !== undefined || amounts.protein !== undefined
    ? { kind: 'fill', ...amounts, save }
    : { kind: 'unknown' };
}
