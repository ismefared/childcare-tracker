import { describe, expect, it } from 'vitest';

import {
  addDays,
  ageInMonthsExact,
  calculateAge,
  daysBetweenLocalDates,
  formatAge,
  formatLocalDate,
  isFutureLocalDate,
  isValidDateString,
  parseLocalDate,
} from '@/utils/date';

describe('date utilities and age calculation', () => {
  it('formats local dates without timezone shifting', () => {
    const date = new Date(2026, 2, 10, 23, 30);
    expect(formatLocalDate(date)).toBe('2026-03-10');
  });

  it('validates calendar dates including leap years', () => {
    expect(isValidDateString('2024-02-29')).toBe(true);
    expect(isValidDateString('2025-02-29')).toBe(false);
    expect(isValidDateString('2025-02-30')).toBe(false);
    expect(isValidDateString('2025-13-01')).toBe(false);
    expect(isValidDateString('not-a-date')).toBe(false);
  });

  it('parses local dates at local midnight', () => {
    const parsed = parseLocalDate('2026-03-10');
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(2);
    expect(parsed.getDate()).toBe(10);
    expect(parsed.getHours()).toBe(0);
  });

  it('calculates years, months and days correctly', () => {
    const age = calculateAge('2024-01-15', new Date(2026, 2, 10, 12, 0));
    expect(age.years).toBe(2);
    expect(age.months).toBe(1);
    expect(age.days).toBe(23);
    expect(age.totalMonths).toBe(25);
    expect(age.exactMonths).toBeGreaterThan(25);
    expect(age.exactMonths).toBeLessThan(26);
  });

  it('handles month-end clamping around leap day', () => {
    const atEndOfFeb = calculateAge('2024-02-29', new Date(2025, 1, 28));
    expect(atEndOfFeb.years).toBe(0);
    expect(atEndOfFeb.months).toBe(11);
    expect(atEndOfFeb.days).toBe(30);

    const atMarch = calculateAge('2024-02-29', new Date(2025, 2, 1));
    expect(atMarch.years).toBe(1);
    expect(atMarch.months).toBe(0);
    expect(atMarch.days).toBe(0);
    expect(atMarch.totalMonths).toBe(12);
  });

  it('rejects dates before birth and invalid dates of birth', () => {
    expect(() => calculateAge('2026-01-01', new Date(2025, 0, 1))).toThrow();
    expect(() => calculateAge('bad-date', new Date(2025, 0, 1))).toThrow();
  });

  it('computes exact months at monthly anniversaries', () => {
    expect(ageInMonthsExact('2025-03-10', new Date(2026, 2, 10, 12, 0))).toBe(12);
    expect(ageInMonthsExact('2024-01-15', new Date(2024, 1, 15, 12, 0))).toBe(1);
  });

  it('formats ages for display', () => {
    expect(formatAge(calculateAge('2024-01-15', new Date(2026, 2, 10)))).toBe('2 yr 1 mo');
    expect(formatAge(calculateAge('2025-10-15', new Date(2026, 2, 10)))).toBe('4 mo 23 d');
    expect(formatAge(calculateAge('2026-03-01', new Date(2026, 2, 10)))).toBe('9 d');
  });

  it('compares local dates for future checks and day differences', () => {
    const now = new Date(2026, 2, 10, 23, 0);
    expect(isFutureLocalDate('2026-03-10', now)).toBe(false);
    expect(isFutureLocalDate('2026-03-11', now)).toBe(true);
    expect(
      daysBetweenLocalDates(parseLocalDate('2026-01-01'), parseLocalDate('2026-03-10')),
    ).toBe(68);
    expect(formatLocalDate(addDays(parseLocalDate('2026-03-10'), 1))).toBe('2026-03-11');
  });
});
