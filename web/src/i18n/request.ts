import { getRequestConfig } from 'next-intl/server';
import { DEFAULT_LOCALE } from './config';

// English ships today. Adding Arabic means adding messages/ar.json and a locale switch;
// layout direction comes from dirFor(), and the UI only uses logical CSS (start/end, ms/me).
export default getRequestConfig(async () => {
  const locale = DEFAULT_LOCALE;
  return { locale, messages: (await import(`../../messages/${locale}.json`)).default };
});
