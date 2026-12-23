export function computeBmi(weightKg: number, heightCm?: number): number | undefined {
  if (!Number.isFinite(weightKg) || weightKg <= 0) return undefined;
  if (heightCm === undefined || !Number.isFinite(heightCm) || heightCm <= 0) return undefined;
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);
  if (!Number.isFinite(bmi) || bmi <= 0) return undefined;
  return Number(bmi.toFixed(2));
}

export function weightChange(
  latest?: { weightKg: number },
  previous?: { weightKg: number },
): number | undefined {
  if (!latest || !previous) return undefined;
  return Number((latest.weightKg - previous.weightKg).toFixed(2));
}

export function heightChange(
  latest?: { heightCm?: number },
  previous?: { heightCm?: number },
): number | undefined {
  if (
    !latest ||
    !previous ||
    latest.heightCm === undefined ||
    previous.heightCm === undefined
  ) {
    return undefined;
  }
  return Number((latest.heightCm - previous.heightCm).toFixed(1));
}
