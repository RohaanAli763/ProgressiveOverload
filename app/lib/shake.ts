// Shake detection from accelerometer readings, kept free of the sensor so it can be tested.
// A shake is a few hard jolts close together: a single bump (phone put down on a bench, a step
// while walking) is one spike and does not count.

export type ShakeOptions = {
  threshold?: number; // total acceleration in g (1 g is the phone lying still)
  spikes?: number; // jolts needed
  windowMs?: number; // all the jolts must fall within this time
  cooldownMs?: number; // ignore everything for this long after a shake
  minGapMs?: number; // jolts closer than this are the same jolt
};

export const SHAKE_DEFAULTS: Required<ShakeOptions> = {
  threshold: 2.3,
  spikes: 3,
  windowMs: 900,
  cooldownMs: 1200,
  minGapMs: 120,
};

export function accelerationMagnitude(x: number, y: number, z: number): number {
  return Math.sqrt(x * x + y * y + z * z);
}

// Feed it every reading; it returns true on the reading that completes a shake.
export function createShakeDetector(options: ShakeOptions = {}) {
  const { threshold, spikes, windowMs, cooldownMs, minGapMs } = { ...SHAKE_DEFAULTS, ...options };
  let times: number[] = [];
  let blockedUntil = 0;

  return {
    push(magnitude: number, now: number): boolean {
      if (now < blockedUntil || magnitude < threshold) return false;
      const last = times[times.length - 1];
      if (last !== undefined && now - last < minGapMs) return false;
      times = times.filter((t) => now - t <= windowMs);
      times.push(now);
      if (times.length < spikes) return false;
      times = [];
      blockedUntil = now + cooldownMs;
      return true;
    },
    reset() {
      times = [];
      blockedUntil = 0;
    },
  };
}
