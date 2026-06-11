/** Offers to restore an unsaved package recovered from IndexedDB after a crash. */
import { useTranslation } from 'react-i18next';

import { currentLanguage } from '../i18n/index.js';
import { useEditor } from '../state/store.js';
import { formatTime } from '../util/format.js';

export function RecoveryBanner() {
  const { t } = useTranslation();
  const restored = useEditor((s) => s.restored);
  const acceptRestore = useEditor((s) => s.acceptRestore);
  const discardRestore = useEditor((s) => s.discardRestore);
  if (restored === null) return null;

  const time = formatTime(restored.savedAt, currentLanguage());

  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm dark:border-amber-800 dark:bg-amber-950/40">
      <span className="font-medium text-amber-800 dark:text-amber-200">
        {t('status.restoredTitle')}
      </span>
      <span className="text-amber-700 dark:text-amber-300">
        {t('status.restoredBody', { time })}
      </span>
      <div className="ml-auto flex gap-2">
        <button type="button" className="primary-button" onClick={acceptRestore}>
          {t('status.keep')}
        </button>
        <button type="button" className="ghost-button" onClick={() => void discardRestore()}>
          {t('status.discard')}
        </button>
      </div>
    </div>
  );
}
