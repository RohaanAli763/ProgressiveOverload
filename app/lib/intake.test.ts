import { calorieStatus, proteinStatus } from './intake';

describe('calorieStatus', () => {
  it('when losing, reports the deficit and then says stop', () => {
    expect(calorieStatus('lose', 1500, 2300, 2700, true)).toEqual({
      tone: 'good',
      message: "You're in a deficit of 1200 calories right now. You can still eat 800.",
    });
    expect(calorieStatus('lose', 2400, 2300, 2700, true).tone).toBe('warn');
    expect(calorieStatus('lose', 3000, 2300, 2700, true)).toEqual({
      tone: 'over',
      message: "Stop eating! You're 300 calories above your maintenance right now.",
    });
  });

  it('when maintaining, asks for more, praises, then says stop', () => {
    expect(calorieStatus('maintain', 2000, 2700, 2700, true).tone).toBe('under');
    expect(calorieStatus('maintain', 2700, 2700, 2700, true).tone).toBe('good');
    expect(calorieStatus('maintain', 3200, 2700, 2700, true).tone).toBe('over');
  });

  it('when building, wants a surplus but not too much', () => {
    expect(calorieStatus('build', 2500, 2970, 2700, true).message).toBe(
      "You're 200 calories under your maintenance. Eat 470 more to build muscle."
    );
    expect(calorieStatus('build', 3000, 2970, 2700, true).tone).toBe('good');
    expect(calorieStatus('build', 3800, 2970, 2700, true).tone).toBe('over');
  });

  it('speaks in the past tense for other days', () => {
    expect(calorieStatus('lose', 2000, 2300, 2700, false).message).toBe('That day you were 700 calories below your maintenance.');
    expect(calorieStatus('lose', 0, 2300, 2700, false).message).toBe('Nothing was logged that day.');
  });
});

describe('proteinStatus', () => {
  it('goes from low to reached to too much', () => {
    expect(proteinStatus('build', 40, 135, true).tone).toBe('warn');
    expect(proteinStatus('build', 100, 135, true).message).toBe('35 g protein to go. Your muscles need it to grow.');
    expect(proteinStatus('build', 140, 135, true).tone).toBe('good');
    expect(proteinStatus('build', 250, 135, true).tone).toBe('warn');
  });
});
