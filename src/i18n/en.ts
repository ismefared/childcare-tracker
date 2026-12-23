export const en = {
  app: {
    name: 'ChildCare Growth & Medication Tracker',
    shortName: 'ChildCare Tracker',
  },
  nav: {
    dashboard: 'Home',
    children: 'Children',
    growth: 'Growth',
    medication: 'Dosage',
    history: 'History',
    reports: 'Reports',
    settings: 'Settings',
  },
  common: {
    save: 'Save',
    cancel: 'Cancel',
    edit: 'Edit',
    delete: 'Delete',
    add: 'Add',
    close: 'Close',
    back: 'Back',
    loading: 'Loading…',
    none: 'None recorded',
    notRecorded: 'Not recorded',
    confirm: 'Confirm',
    download: 'Download',
    print: 'Generate PDF',
    retry: 'Try again',
  },
  a11y: {
    skipToContent: 'Skip to main content',
    openMenu: 'Open navigation menu',
    closeMenu: 'Close navigation menu',
    toggleTheme: 'Toggle colour theme',
  },
} as const;

export type TranslationCatalog = typeof en;
