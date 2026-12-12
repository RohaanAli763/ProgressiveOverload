// Weight and height boxes showing both units side by side in one field. Typing in one fills in the other.
// The values passed in and out are always kg and cm.
import React, { useState } from 'react';
import { cmFromFeet, feetFromCm, kgFromLb, lbFromKg } from '../../lib/nutrition';
import { SplitField, toNumber } from './Fields';

const decimal = { keyboardType: 'decimal-pad', maxLength: 5, selectTextOnFocus: true } as const;
const whole = { keyboardType: 'number-pad', selectTextOnFocus: true } as const;

const lbText = (kg: string) => (toNumber(kg) > 0 ? String(lbFromKg(toNumber(kg))) : '');
function feetText(cm: string) {
  if (!(toNumber(cm) > 0)) return { feet: '', inches: '' };
  const { feet, inches } = feetFromCm(toNumber(cm));
  return { feet: String(feet), inches: String(inches) };
}

export function WeightFields({ kg, onChange }: { kg: string; onChange: (kg: string) => void }) {
  const [lb, setLb] = useState(() => lbText(kg));

  const changeKg = (text: string) => {
    onChange(text);
    setLb(lbText(text));
  };
  const changeLb = (text: string) => {
    setLb(text);
    onChange(toNumber(text) > 0 ? String(kgFromLb(toNumber(text))) : '');
  };

  return (
    <SplitField
      label="Weight"
      parts={[
        { unit: 'kg', value: kg, onChangeText: changeKg, ...decimal },
        { unit: 'lb', value: lb, onChangeText: changeLb, ...decimal },
      ]}
    />
  );
}

export function HeightFields({ cm, onChange }: { cm: string; onChange: (cm: string) => void }) {
  const [ft, setFt] = useState(() => feetText(cm));

  const changeCm = (text: string) => {
    onChange(text);
    setFt(feetText(text));
  };
  const changeFeet = (next: { feet: string; inches: string }) => {
    setFt(next);
    const feet = toNumber(next.feet);
    const inches = next.inches.trim() === '' ? 0 : toNumber(next.inches);
    onChange(feet > 0 && inches >= 0 ? String(cmFromFeet(feet, inches)) : '');
  };

  return (
    <SplitField
      label="Height"
      parts={[
        { unit: 'cm', value: cm, onChangeText: changeCm, ...decimal },
        { unit: 'ft', value: ft.feet, onChangeText: (feet) => changeFeet({ ...ft, feet }), ...whole, maxLength: 1 },
        { unit: 'in', value: ft.inches, onChangeText: (inches) => changeFeet({ ...ft, inches }), ...whole, maxLength: 2 },
      ]}
    />
  );
}
