/** Shown when no package is open: prompts to create or open one. */
import { useTranslation } from 'react-i18next';

export function StartScreen({ onNew }: { onNew: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
      <h2 className="text-2xl font-semibold">{t('status.noPackage')}</h2>
      <p className="max-w-md text-slate-500">{t('status.openOrCreate')}</p>
      <button type="button" className="primary-button" onClick={onNew}>
        {t('toolbar.new')}
      </button>
    </div>
  );
}
