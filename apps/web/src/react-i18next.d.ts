import 'react-i18next';

import type { Resources } from './i18n/en.js';

declare module 'react-i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: Resources };
  }
}
