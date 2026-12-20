const LEGACY_STORAGE_KEYS = [
  ['fretboard-custom-tunings', 'jammatrix-custom-tunings'],
  ['fretboard-drill-stats', 'jammatrix-drill-stats'],
  ['fretboard-progression', 'jammatrix-progression'],
  ['fretboard-learning-lessons', 'jammatrix-learning-lessons'],
  ['guitartrainer-completed-exercises', 'jammatrix-completed-exercises'],
] as const;

export function migrateLegacyStorage(): void {
  for (const [legacyKey, currentKey] of LEGACY_STORAGE_KEYS) {
    try {
      const legacyValue = window.localStorage.getItem(legacyKey);
      if (legacyValue === null) continue;

      if (window.localStorage.getItem(currentKey) === null) {
        window.localStorage.setItem(currentKey, legacyValue);
      }
      window.localStorage.removeItem(legacyKey);
    } catch (error) {
      console.warn(`Could not migrate saved data from ${legacyKey}.`, error);
    }
  }
}
