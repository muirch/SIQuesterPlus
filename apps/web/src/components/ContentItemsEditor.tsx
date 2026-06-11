/**
 * Editor for a content param's items (siq-format.md §3.4): per item a type, an
 * inline value or media reference, placement, duration and wait-for-finish.
 * Hands the whole new array back; the caller commits it into the model.
 */
import {
  collectionNameForContentType,
  ContentPlacements,
  ContentTypes,
  createContentItem,
  defaultPlacement,
  effectivePlacement,
  type ContentItem,
} from '@siquesterplus/core';
import { useTranslation } from 'react-i18next';

import { CheckboxField, NumberField, SelectField } from './fields.js';
import { MediaPicker } from './MediaPicker.js';

const CONTENT_TYPE_OPTIONS = [
  ContentTypes.Text,
  ContentTypes.Image,
  ContentTypes.Audio,
  ContentTypes.Video,
  ContentTypes.Html,
];

const PLACEMENT_OPTIONS = [
  ContentPlacements.Screen,
  ContentPlacements.Replic,
  ContentPlacements.Background,
];

interface ContentItemsEditorProps {
  items: readonly ContentItem[];
  onChange: (items: ContentItem[]) => void;
}

export function ContentItemsEditor({ items, onChange }: ContentItemsEditorProps) {
  const { t } = useTranslation();

  const update = (index: number, recipe: (item: ContentItem) => void): void => {
    const copy = items.map((item) => ({ ...item }));
    const target = copy[index];
    if (target !== undefined) recipe(target);
    onChange(copy);
  };

  const move = (index: number, delta: number): void => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const copy = [...items];
    const [item] = copy.splice(index, 1);
    if (item !== undefined) copy.splice(target, 0, item);
    onChange(copy);
  };

  return (
    <div className="content-items">
      {items.length === 0 && <p className="muted">{t('content.empty')}</p>}
      {items.map((item, index) => {
        const collection = collectionNameForContentType(item.type);
        return (
          <div className="content-item" key={index}>
            <div className="content-item-row">
              <SelectField
                label={t('content.type')}
                value={item.type}
                options={CONTENT_TYPE_OPTIONS.map((type) => ({
                  value: type,
                  label: t(`content.types.${type}`),
                }))}
                onChange={(type) => {
                  update(index, (draft) => {
                    draft.type = type;
                    draft.value = '';
                    draft.isRef = type !== ContentTypes.Text;
                    delete draft.placement;
                  });
                }}
              />
              <div className="content-item-actions">
                <button
                  type="button"
                  className="icon-button"
                  title={t('content.moveUp')}
                  disabled={index === 0}
                  onClick={() => {
                    move(index, -1);
                  }}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="icon-button"
                  title={t('content.moveDown')}
                  disabled={index === items.length - 1}
                  onClick={() => {
                    move(index, 1);
                  }}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="icon-button danger"
                  title={t('content.remove')}
                  onClick={() => {
                    onChange(items.filter((_, i) => i !== index));
                  }}
                >
                  ✕
                </button>
              </div>
            </div>

            {item.type === ContentTypes.Text || !item.isRef ? (
              <label className="field">
                <span className="field-label">{t('content.value')}</span>
                <textarea
                  value={item.value}
                  rows={item.type === ContentTypes.Text ? 2 : 1}
                  spellCheck={item.type === ContentTypes.Text}
                  placeholder={
                    item.type === ContentTypes.Text ? t('content.textPlaceholder') : undefined
                  }
                  onChange={(e) => {
                    update(index, (draft) => {
                      draft.value = e.target.value;
                    });
                  }}
                />
              </label>
            ) : (
              collection !== undefined && (
                <label className="field">
                  <span className="field-label">{t('content.media')}</span>
                  <MediaPicker
                    collection={collection}
                    value={item.value}
                    onChange={(name) => {
                      update(index, (draft) => {
                        draft.value = name;
                      });
                    }}
                  />
                </label>
              )
            )}

            {item.type !== ContentTypes.Text && (
              <CheckboxField
                label={t('content.media')}
                checked={item.isRef}
                onChange={(checked) => {
                  update(index, (draft) => {
                    draft.isRef = checked;
                  });
                }}
              />
            )}

            <div className="content-item-row">
              <SelectField
                label={t('content.placement')}
                value={effectivePlacement(item)}
                options={PLACEMENT_OPTIONS.map((placement) => ({
                  value: placement,
                  label: t(`content.placements.${placement}`),
                }))}
                onChange={(placement) => {
                  update(index, (draft) => {
                    if (placement === defaultPlacement(draft.type)) {
                      delete draft.placement;
                    } else {
                      draft.placement = placement;
                    }
                  });
                }}
              />
              <NumberField
                label={t('content.duration')}
                value={item.durationSeconds}
                min={0}
                onCommit={(value) => {
                  update(index, (draft) => {
                    draft.durationSeconds = value;
                  });
                }}
              />
            </div>

            <CheckboxField
              label={t('content.waitForFinish')}
              checked={item.waitForFinish}
              onChange={(checked) => {
                update(index, (draft) => {
                  draft.waitForFinish = checked;
                });
              }}
            />
          </div>
        );
      })}
      <button
        type="button"
        className="ghost-button"
        onClick={() => {
          onChange([...items, createContentItem()]);
        }}
      >
        + {t('content.addItem')}
      </button>
    </div>
  );
}
