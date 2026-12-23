import type { CanonicalIngredient } from '@/types/domain';

export interface ScreeningSuggestion {
  code: string;
  label: string;
}

/**
 * Screening items offered as labels only. Severity (BLOCK or WARN) is a
 * clinical decision and must be selected by the person verifying the
 * configuration; no severity or dosing value is pre-filled.
 */
export const SCREENING_CATALOG: Record<CanonicalIngredient, ScreeningSuggestion[]> = {
  PARACETAMOL: [
    { code: 'liver_disease', label: 'Liver disease' },
    { code: 'other_paracetamol_product', label: 'Other paracetamol-containing product in use' },
    { code: 'malnutrition', label: 'Malnutrition or low body weight for age' },
  ],
  IBUPROFEN: [
    { code: 'dehydration', label: 'Dehydration' },
    { code: 'vomiting_diarrhoea', label: 'Vomiting or diarrhoea with dehydration risk' },
    { code: 'kidney_disease', label: 'Kidney disease' },
    { code: 'gi_bleeding_ulcer', label: 'Gastrointestinal bleeding or ulcer history' },
    { code: 'nsaid_allergy', label: 'NSAID allergy' },
    { code: 'asthma_nsaid_reaction', label: 'Asthma or previous NSAID reaction' },
    { code: 'other_nsaid_product', label: 'Other NSAID-containing product in use' },
  ],
  CETIRIZINE: [
    { code: 'renal_impairment', label: 'Renal impairment' },
    { code: 'other_antihistamine', label: 'Other antihistamine product in use' },
  ],
};
