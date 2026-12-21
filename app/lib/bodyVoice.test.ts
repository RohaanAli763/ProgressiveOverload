import { parseBodyVoice } from './bodyVoice';

describe('parseBodyVoice', () => {
  it('reads metric measurements and age from one utterance', () => {
    expect(parseBodyVoice('25 years old, seventy kilos, one hundred seventy five centimeters'))
      .toEqual({ kind: 'fill', age: 25, weightKg: 70, heightCm: 175 });
  });

  it('converts imperial readings and allows individual fields', () => {
    expect(parseBodyVoice('154 pounds and 5 feet 10 inches'))
      .toMatchObject({ kind: 'fill', weightKg: 69.9, heightCm: 177.8 });
    expect(parseBodyVoice('age 19')).toMatchObject({ kind: 'fill', age: 19 });
  });

  it.each(['5 feet 10', '10 kilograms', '70 kg and 150 pounds', '26.5 years old', '-70 kg'])
    ('rejects ambiguous or invalid input: %s', (text) => {
      expect(parseBodyVoice(text)).toEqual({ kind: 'unknown' });
    });
});
