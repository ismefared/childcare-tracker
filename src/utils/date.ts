const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface AgeParts {
  years: number;
  months: number;
  days: number;
  totalMonths: number;
  exactMonths: number;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatLocalDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayLocalDate(now: Date = new Date()): string {
  return formatLocalDate(now);
}

export function isValidDateString(value: string): boolean {
  const match = DATE_ONLY_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
  );
}

export function parseLocalDate(value: string): Date {
  if (!isValidDateString(value)) {
    throw new Error(`Invalid date string: ${value}`);
  }
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function isValidDate(value: Date): boolean {
  return value instanceof Date && !Number.isNaN(value.getTime());
}

export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function addMonthsClamped(date: Date, months: number): Date {
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();
  const targetMonthIndex = month + months;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const maxDay = daysInMonth(targetYear, normalizedMonth);
  return new Date(targetYear, normalizedMonth, Math.min(day, maxDay));
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function daysBetweenLocalDates(fromDate: Date, toDate: Date): number {
  const from = Date.UTC(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  const to = Date.UTC(toDate.getFullYear(), toDate.getMonth(), toDate.getDate());
  return Math.round((to - from) / 86_400_000);
}

/**
 * Computes exact age using local calendar dates.
 * `totalMonths` counts completed months; `exactMonths` adds a fractional month
 * based on elapsed time between the last and next monthly anniversaries.
 */
export function calculateAge(dateOfBirth: string, asOfDate: Date | string): AgeParts {
  const dob = parseLocalDate(dateOfBirth);
  const asOf = typeof asOfDate === 'string' ? parseLocalDate(asOfDate) : asOfDate;
  if (!isValidDate(asOf)) {
    throw new Error('Invalid reference date');
  }
  const asOfLocal = new Date(asOf.getFullYear(), asOf.getMonth(), asOf.getDate());
  if (asOfLocal.getTime() < dob.getTime()) {
    throw new Error('Reference date is before date of birth');
  }

  let years = asOfLocal.getFullYear() - dob.getFullYear();
  let months = asOfLocal.getMonth() - dob.getMonth();
  let days = asOfLocal.getDate() - dob.getDate();

  if (days < 0) {
    months -= 1;
    const previousMonth = asOfLocal.getMonth() - 1;
    const previousMonthIndex = ((previousMonth % 12) + 12) % 12;
    const previousYear =
      asOfLocal.getFullYear() + Math.floor(previousMonth / 12);
    days += daysInMonth(previousYear, previousMonthIndex);
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const totalMonths = years * 12 + months;
  const lastAnniversary = addMonthsClamped(dob, totalMonths);
  const nextAnniversary = addMonthsClamped(dob, totalMonths + 1);
  const span = nextAnniversary.getTime() - lastAnniversary.getTime();
  const elapsed = asOfLocal.getTime() - lastAnniversary.getTime();
  const fraction = span > 0 ? Math.min(Math.max(elapsed / span, 0), 1) : 0;

  return {
    years,
    months,
    days,
    totalMonths,
    exactMonths: totalMonths + fraction,
  };
}

export function ageInMonthsExact(dateOfBirth: string, asOfDate: Date | string): number {
  return calculateAge(dateOfBirth, asOfDate).exactMonths;
}

export function formatAge(age: AgeParts): string {
  if (age.years > 0) {
    return `${age.years} yr ${age.months} mo`;
  }
  if (age.totalMonths > 0) {
    return `${age.totalMonths} mo ${age.days} d`;
  }
  return `${age.days} d`;
}

export function formatAgeDetailed(age: AgeParts): string {
  if (age.years > 0) {
    return `${age.years} yr ${age.months} mo ${age.days} d`;
  }
  if (age.totalMonths > 0) {
    return `${age.totalMonths} mo ${age.days} d`;
  }
  return `${age.days} d`;
}

export function formatDisplayDate(value: string | Date): string {
  const date = typeof value === 'string' ? value : formatLocalDate(value);
  try {
    return parseLocalDate(date).toLocaleDateString('en-MY', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return date;
  }
}

export function formatDisplayDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-MY', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function isFutureLocalDate(dateString: string, now: Date = new Date()): boolean {
  return parseLocalDate(dateString).getTime() > parseLocalDate(formatLocalDate(now)).getTime();
}

export function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * 3_600_000);
}

export function startOfNextLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
}
