export const LOCALES = ['en'] as const;
export type Locale = (typeof LOCALES)[number] | 'ar';
export const DEFAULT_LOCALE: (typeof LOCALES)[number] = 'en';
const RTL = new Set(['ar', 'he', 'fa', 'ur']);
export const dirFor = (locale: string): 'rtl' | 'ltr' => (RTL.has(locale) ? 'rtl' : 'ltr');
