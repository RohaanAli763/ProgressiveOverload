import { accelerationMagnitude, createShakeDetector } from './shake';

describe('accelerationMagnitude', () => {
  it('is 1 g for a phone lying still', () => {
    expect(accelerationMagnitude(0, 0, 1)).toBeCloseTo(1);
  });
});

describe('createShakeDetector', () => {
  it('fires on three hard jolts close together', () => {
    const d = createShakeDetector();
    expect(d.push(3, 0)).toBe(false);
    expect(d.push(3, 200)).toBe(false);
    expect(d.push(3, 400)).toBe(true);
  });

  it('ignores a single bump', () => {
    const d = createShakeDetector();
    expect(d.push(4, 0)).toBe(false);
    expect(d.push(1, 100)).toBe(false);
    expect(d.push(1, 3000)).toBe(false);
  });

  it('ignores soft movement', () => {
    const d = createShakeDetector();
    for (let t = 0; t < 2000; t += 150) expect(d.push(1.6, t)).toBe(false);
  });

  it('does not count jolts that are too far apart', () => {
    const d = createShakeDetector();
    expect(d.push(3, 0)).toBe(false);
    expect(d.push(3, 600)).toBe(false);
    expect(d.push(3, 1300)).toBe(false); // the first one is out of the window by now
  });

  it('treats readings of one jolt as a single spike', () => {
    const d = createShakeDetector();
    expect(d.push(3, 0)).toBe(false);
    expect(d.push(3, 50)).toBe(false);
    expect(d.push(3, 100)).toBe(false);
    expect(d.push(3, 150)).toBe(false);
  });

  it('waits out the cooldown before firing again', () => {
    const d = createShakeDetector();
    d.push(3, 0);
    d.push(3, 200);
    expect(d.push(3, 400)).toBe(true);
    expect(d.push(3, 600)).toBe(false);
    expect(d.push(3, 800)).toBe(false);
    expect(d.push(3, 1000)).toBe(false);
    d.push(3, 1700);
    d.push(3, 1900);
    expect(d.push(3, 2100)).toBe(true);
  });
});
