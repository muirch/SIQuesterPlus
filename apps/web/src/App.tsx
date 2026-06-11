/**
 * App shell: toolbar, recovery banner, then a sidebar (structure tree + media /
 * validation switches) beside the editor pane chosen by the current selection.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { MediaPanel } from './components/MediaPanel.js';
import { NewPackageDialog } from './components/NewPackageDialog.js';
import { PackageEditor } from './components/editors/PackageEditor.js';
import { QuestionEditor } from './components/editors/QuestionEditor.js';
import { RoundEditor } from './components/editors/RoundEditor.js';
import { ThemeEditor } from './components/editors/ThemeEditor.js';
import { RecoveryBanner } from './components/RecoveryBanner.js';
import { StartScreen } from './components/StartScreen.js';
import { Toolbar } from './components/Toolbar.js';
import { Tree } from './components/Tree.js';
import { ValidationPanel } from './components/ValidationPanel.js';
import { useEditor } from './state/store.js';
import { applyTheme, loadTheme, type Theme } from './util/theme.js';

export function App() {
  const { t } = useTranslation();
  const doc = useEditor((s) => s.doc);
  const selection = useEditor((s) => s.selection);
  const select = useEditor((s) => s.select);
  const checkAutosave = useEditor((s) => s.checkAutosave);

  const [theme, setTheme] = useState<Theme>(() => loadTheme());
  const [showNew, setShowNew] = useState(false);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    void checkAutosave();
  }, [checkAutosave]);

  // warn before leaving with unsaved changes
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent): void => {
      if (useEditor.getState().dirty) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => {
      window.removeEventListener('beforeunload', handler);
    };
  }, []);

  const toggleTheme = (): void => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  return (
    <div className="flex h-screen flex-col">
      <Toolbar
        onNew={() => {
          setShowNew(true);
        }}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
      <RecoveryBanner />

      {doc === null ? (
        <StartScreen
          onNew={() => {
            setShowNew(true);
          }}
        />
      ) : (
        <div className="flex min-h-0 flex-1">
          <aside className="flex w-72 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800">
            <div className="flex gap-1 border-b border-slate-200 p-2 dark:border-slate-800">
              <button
                type="button"
                className={`ghost-button flex-1 ${selection.kind === 'media' ? 'ring-2 ring-sky-500/40' : ''}`}
                onClick={() => {
                  select({ kind: 'media', collection: 'Images' });
                }}
              >
                {t('tree.media')}
              </button>
              <button
                type="button"
                className={`ghost-button flex-1 ${selection.kind === 'validation' ? 'ring-2 ring-sky-500/40' : ''}`}
                onClick={() => {
                  select({ kind: 'validation' });
                }}
              >
                {t('tree.validation')}
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <Tree pkg={doc.package} />
            </div>
          </aside>

          <main className="min-w-0 flex-1 overflow-y-auto p-5">
            <EditorPane />
          </main>
        </div>
      )}

      {showNew && (
        <NewPackageDialog
          onClose={() => {
            setShowNew(false);
          }}
        />
      )}
    </div>
  );
}

function EditorPane() {
  const doc = useEditor((s) => s.doc);
  const selection = useEditor((s) => s.selection);
  if (doc === null) return null;
  const pkg = doc.package;

  switch (selection.kind) {
    case 'media':
      return <MediaPanel />;
    case 'validation':
      return <ValidationPanel />;
    case 'round': {
      const round = pkg.rounds[selection.round];
      return round === undefined ? (
        <PackageEditor pkg={pkg} />
      ) : (
        <RoundEditor round={round} index={selection.round} />
      );
    }
    case 'theme': {
      const theme = pkg.rounds[selection.round]?.themes[selection.theme];
      return theme === undefined ? (
        <PackageEditor pkg={pkg} />
      ) : (
        <ThemeEditor theme={theme} round={selection.round} index={selection.theme} />
      );
    }
    case 'question': {
      const question =
        pkg.rounds[selection.round]?.themes[selection.theme]?.questions[selection.question];
      return question === undefined ? (
        <PackageEditor pkg={pkg} />
      ) : (
        <QuestionEditor
          question={question}
          round={selection.round}
          theme={selection.theme}
          index={selection.question}
        />
      );
    }
    default:
      return <PackageEditor pkg={pkg} />;
  }
}
