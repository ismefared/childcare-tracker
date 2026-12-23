export const EMERGENCY_NOTE_KEY = 'childcare.emergencyNote';

/** Reads the optional local emergency note saved in Settings. */
export function getEmergencyNote(): string {
  try {
    return window.localStorage.getItem(EMERGENCY_NOTE_KEY) ?? '';
  } catch {
    return '';
  }
}
