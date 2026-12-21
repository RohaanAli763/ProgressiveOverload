import { parseFoodVoice } from './foodVoice';

describe('parseFoodVoice', () => {
  it('fills both fields with spoken amounts and supports a save command', () => {
    expect(parseFoodVoice('three hundred and fifty calories and twenty five and a half grams of protein save'))
      .toEqual({ kind: 'fill', calories: 350, protein: 25.5, save: true });
  });

  it('accepts grouped digits, units and individual amounts without clearing other fields', () => {
    expect(parseFoodVoice('1,200 kcal')).toEqual({ kind: 'fill', calories: 1200, save: false });
    expect(parseFoodVoice('one thousand two hundred calories')).toEqual({ kind: 'fill', calories: 1200, save: false });
    expect(parseFoodVoice('protein 25.5')).toEqual({ kind: 'fill', protein: 25.5, save: false });
    expect(parseFoodVoice('0 grams of protein')).toEqual({ kind: 'fill', protein: 0, save: false });
  });

  it('supports saving and cancelling the form', () => {
    expect(parseFoodVoice('save')).toEqual({ kind: 'save' });
    expect(parseFoodVoice('cancel')).toEqual({ kind: 'cancel' });
  });

  it.each(['80 by 8', '350 calories 25 save', '-5 kcal save', '501 grams of protein', '10001 calories'])
    ('rejects ambiguous or out-of-range input: %s', (say) => {
      expect(parseFoodVoice(say)).toEqual({ kind: 'unknown' });
    });
});
