// What to say about a day's eating, and how good or bad it is, for each kind of goal.
import type { GoalKind } from './nutrition';

// under = room left, good = on target, warn = careful, over = too much.
export type Tone = 'under' | 'good' | 'warn' | 'over';
export type Status = { tone: Tone; message: string };

export function calorieStatus(
  goal: GoalKind,
  eaten: number,
  target: number,
  maintenance: number,
  isToday: boolean
): Status {
  const above = Math.round(eaten - maintenance);
  const left = Math.round(target - eaten);

  let tone: Tone;
  if (goal === 'lose') tone = above > 0 ? 'over' : eaten >= target * 0.9 ? 'warn' : 'good';
  else if (goal === 'maintain') {
    tone = eaten > maintenance * 1.15 ? 'over' : eaten > maintenance * 1.05 ? 'warn' : eaten >= maintenance * 0.95 ? 'good' : 'under';
  } else tone = eaten > target * 1.25 ? 'over' : eaten > target * 1.1 ? 'warn' : eaten >= target * 0.95 ? 'good' : 'under';

  const compared = above === 0 ? 'right at' : `${Math.abs(above)} calories ${above > 0 ? 'above' : 'below'}`;
  if (!isToday) {
    return { tone, message: eaten === 0 ? 'Nothing was logged that day.' : `That day you were ${compared} your maintenance.` };
  }
  if (eaten === 0) return { tone, message: `Nothing logged yet. You have ${target} calories to eat today.` };

  if (goal === 'lose') {
    if (above > 0) return { tone, message: `Stop eating! You're ${above} calories above your maintenance right now.` };
    const deficit = `You're in a deficit of ${-above} calories right now.`;
    return { tone, message: left > 0 ? `${deficit} You can still eat ${left}.` : `Stop eating, you've hit your limit. ${deficit}` };
  }
  if (goal === 'maintain') {
    if (tone === 'under') return { tone, message: `Eat ${Math.round(maintenance - eaten)} more calories to stay at your weight.` };
    if (tone === 'good') return { tone, message: "Spot on. You're right around your maintenance." };
    return { tone, message: `Stop eating, you're ${above} calories above your maintenance right now.` };
  }
  if (tone === 'under') {
    const where = above < 0 ? `${-above} calories under your maintenance` : `${above} calories above your maintenance`;
    return { tone, message: `You're ${where}. Eat ${left} more to build muscle.` };
  }
  if (tone === 'good') return { tone, message: `Goal reached. You're in a surplus of ${above} calories.` };
  return { tone, message: `Stop eating, you're ${above} calories above your maintenance, more than you need to build muscle.` };
}

const PROTEIN_WHY: Record<GoalKind, string> = {
  lose: 'It protects your muscle while you lose fat.',
  maintain: 'It keeps your muscle where it is.',
  build: 'Your muscles need it to grow.',
};

export function proteinStatus(goal: GoalKind, eaten: number, target: number, isToday: boolean): Status {
  const left = Math.round(target - eaten);
  const tone: Tone = eaten > target * 1.5 ? 'warn' : left <= 0 ? 'good' : eaten >= target * 0.5 ? 'under' : 'warn';

  if (!isToday) return { tone, message: `That day you had ${eaten} of ${target} g protein.` };
  if (eaten === 0) return { tone, message: `No protein logged yet. Aim for ${target} g today.` };
  if (left > 0) return { tone, message: `${left} g protein to go. ${PROTEIN_WHY[goal]}` };
  if (tone === 'warn') return { tone, message: `${-left} g over your protein goal. No need for more today.` };
  return { tone, message: 'Protein goal reached. Well done.' };
}
