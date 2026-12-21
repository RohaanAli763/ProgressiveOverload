import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import NumberWheel from '../accessible/NumberWheel';
import { cmFromFeet, feetFromCm, kgFromLb, lbFromKg, LIMITS } from '../../lib/nutrition';
import { buildValues } from '../../lib/wheel';

export const BODY_UNITS = [
  { key: 'metric', label: 'Metric' },
  { key: 'imperial', label: 'Imperial' },
] as const;
export type BodyUnits = typeof BODY_UNITS[number]['key'];

const KG_VALUES = buildValues(...LIMITS.weightKg, 1);
const MIN_LB = lbFromKg(LIMITS.weightKg[0]);
const MAX_LB = lbFromKg(LIMITS.weightKg[1]) + 1;
const LB_VALUES = buildValues(MIN_LB, MAX_LB, 2);
const CM_VALUES = buildValues(...LIMITS.heightCm, 1);
const FEET_VALUES = buildValues(3, 8, 1);
const INCH_VALUES = buildValues(0, 11, 1);

export function WeightFields({ kg, onChange, units }: {
  kg: number | null;
  onChange: (kg: number) => void;
  units: BodyUnits;
}) {
  const [enteredLb, setEnteredLb] = useState<number | null>(null);
  const imperial = units === 'imperial';
  const lb = enteredLb !== null && kgFromLb(enteredLb) === kg ? enteredLb : lbFromKg(kg ?? 70);
  return (
    <NumberWheel
      key={units}
      compact
      base={imperial ? LB_VALUES : KG_VALUES}
      value={imperial ? lb : kg ?? 70}
      isUnset={kg === null}
      onChange={(value) => {
        setEnteredLb(imperial ? value : null);
        onChange(imperial ? kgFromLb(value) : value);
      }}
      label="Weight"
      unit={imperial ? 'lb' : 'kg'}
      spokenUnit={imperial ? 'pounds' : 'kilograms'}
      typedMax={imperial ? MAX_LB : LIMITS.weightKg[1]}
    />
  );
}

export function HeightFields({ cm, onChange, units }: {
  cm: number | null;
  onChange: (cm: number) => void;
  units: BodyUnits;
}) {
  const [enteredInches, setEnteredInches] = useState<number | null>(null);
  if (units === 'metric') {
    return (
      <View style={styles.row}>
        <NumberWheel
          compact
          base={CM_VALUES}
          value={cm ?? 170}
          isUnset={cm === null}
          onChange={onChange}
          label="Height"
          unit="cm"
          spokenUnit="centimeters"
          typedMax={LIMITS.heightCm[1]}
        />
      </View>
    );
  }

  const height = cm === null ? null : feetFromCm(cm);
  const inches = height?.inches ?? enteredInches ?? 0;
  return (
    <View style={styles.row}>
      <NumberWheel
        compact
        base={FEET_VALUES}
        value={height?.feet ?? 5}
        isUnset={height === null}
        onChange={(feet) => onChange(cmFromFeet(feet, inches))}
        label="Height"
        unit="ft"
        spokenUnit="feet"
        integer
        typedMax={FEET_VALUES[FEET_VALUES.length - 1]}
      />
      <NumberWheel
        compact
        base={INCH_VALUES}
        value={inches}
        isUnset={height === null && enteredInches === null}
        onChange={(nextInches) => {
          setEnteredInches(nextInches);
          if (height) onChange(cmFromFeet(height.feet, nextInches));
        }}
        label="Inches"
        unit="in"
        spokenUnit="inches"
        integer
        typedMax={INCH_VALUES[INCH_VALUES.length - 1]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
});
