import { cmFromFeet, inRange, kgFromLb, LIMITS } from './nutrition';
import { readNumber, tokenizeVoice } from './voiceCommand';

export const BODY_VOICE_HELP = 'Say “25 years old, 70 kilograms, 175 centimeters”.';
export const BODY_VOICE_WORDS = ['years old', 'kilograms', 'pounds', 'centimeters', 'feet', 'inches'];

export type BodyVoiceCommand =
  | { kind: 'fill'; age?: number; weightKg?: number; heightCm?: number }
  | { kind: 'unknown' };

type Measure = 'age' | 'kg' | 'lb' | 'cm' | 'ft' | 'in';
const UNITS = new Map<string, Measure>([
  ['age', 'age'], ['year', 'age'], ['years', 'age'],
  ['kg', 'kg'], ['kilo', 'kg'], ['kilos', 'kg'], ['kilogram', 'kg'], ['kilograms', 'kg'],
  ['lb', 'lb'], ['lbs', 'lb'], ['pound', 'lb'], ['pounds', 'lb'],
  ['cm', 'cm'], ['centimeter', 'cm'], ['centimeters', 'cm'], ['centimetres', 'cm'],
  ['ft', 'ft'], ['foot', 'ft'], ['feet', 'ft'],
  ['in', 'in'], ['inch', 'in'], ['inches', 'in'],
]);

export function parseBodyVoice(text: string): BodyVoiceCommand {
  if (/(?:^|\s)[−-]\s*\d|\b(?:minus|negative)\b/i.test(text)) return { kind: 'unknown' };
  const tokens = tokenizeVoice(text);
  const amounts: Partial<Record<Measure, number>> = {};
  let lastSuffix = -1;
  for (let i = 0; i < tokens.length;) {
    const number = readNumber(tokens, i);
    if (!number) {
      i++;
      continue;
    }
    const suffix = UNITS.get(tokens[number.next]);
    const unit = suffix ?? (i - 1 === lastSuffix ? undefined : UNITS.get(tokens[i - 1]));
    if (unit === undefined || amounts[unit] !== undefined) return { kind: 'unknown' };
    amounts[unit] = number.value;
    if (suffix) lastSuffix = number.next;
    i = number.next;
  }

  const { age, kg, lb, cm, ft, in: inches } = amounts;
  if ((kg !== undefined && lb !== undefined) || (cm !== undefined && (ft !== undefined || inches !== undefined))) {
    return { kind: 'unknown' };
  }
  const weightKg = kg ?? (lb === undefined ? undefined : kgFromLb(lb));
  const heightCm = cm ?? (ft === undefined && inches === undefined ? undefined : cmFromFeet(ft ?? 0, inches ?? 0));
  if ((age !== undefined && (!Number.isInteger(age) || !inRange(age, LIMITS.age))) ||
    (weightKg !== undefined && !inRange(weightKg, LIMITS.weightKg)) ||
    (heightCm !== undefined && !inRange(heightCm, LIMITS.heightCm))) return { kind: 'unknown' };
  if (age === undefined && weightKg === undefined && heightCm === undefined) return { kind: 'unknown' };
  return { kind: 'fill', age, weightKg, heightCm };
}
