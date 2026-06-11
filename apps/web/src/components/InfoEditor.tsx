/**
 * Editor for an `Info` block (authors, sources, comments, showman comments),
 * shared by package/round/theme/question editors. `patch` navigates to the
 * right `info` and runs the recipe as one undoable commit.
 */
import type { Info } from '@siquesterplus/core';
import { useTranslation } from 'react-i18next';

import { TextArea } from './fields.js';
import { StringList } from './StringList.js';

interface InfoEditorProps {
  info: Info;
  patch: (recipe: (info: Info) => void) => void;
}

export function InfoEditor({ info, patch }: InfoEditorProps) {
  const { t } = useTranslation();
  // present-but-empty stays open (an empty value is simply omitted on save)
  const hasShowman = info.showmanComments !== undefined;

  return (
    <div className="info-editor">
      <StringList
        label={t('info.authors')}
        values={info.authors}
        addLabel={t('info.addAuthor')}
        placeholder={t('info.authorPlaceholder')}
        removeLabel={t('common.remove')}
        onChange={(values) => {
          patch((draft) => {
            draft.authors = values;
          });
        }}
      />
      <StringList
        label={t('info.sources')}
        values={info.sources}
        addLabel={t('info.addSource')}
        placeholder={t('info.sourcePlaceholder')}
        removeLabel={t('common.remove')}
        onChange={(values) => {
          patch((draft) => {
            draft.sources = values;
          });
        }}
      />
      <TextArea
        label={t('info.comments')}
        value={info.comments}
        placeholder={t('info.commentsPlaceholder')}
        onCommit={(value) => {
          patch((draft) => {
            draft.comments = value;
          });
        }}
      />
      {hasShowman ? (
        <TextArea
          label={t('info.showmanComments')}
          value={info.showmanComments ?? ''}
          onCommit={(value) => {
            patch((draft) => {
              draft.showmanComments = value;
            });
          }}
        />
      ) : (
        <button
          type="button"
          className="ghost-button"
          onClick={() => {
            patch((draft) => {
              draft.showmanComments = '';
            });
          }}
        >
          + {t('info.showmanCommentsToggle')}
        </button>
      )}
    </div>
  );
}
