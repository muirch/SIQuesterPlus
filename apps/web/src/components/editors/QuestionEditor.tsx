/**
 * Question editor: price, type, body/answer content, answer input type and its
 * extras (deviation, select options), type-specific params (stake/secret price
 * range, announced theme, who-answers), right/wrong answers, and the info block.
 * All well-known params are read/written through questionModel helpers.
 */
import {
  AnswerTypes,
  ContentTypes,
  createContentItem,
  INVALID_PRICE,
  QuestionTypes,
  StepParameterValues,
  type Question,
} from '@siquesterplus/core';
import { useTranslation } from 'react-i18next';

import { editQuestion } from '../../state/edit.js';
import {
  getAnswerOptions,
  getContentItems,
  getNumberSetParam,
  getSimpleParam,
  nextOptionLabel,
  questionShape,
  QUESTION_PARAM,
  setAnswerOptions,
  setContentItems,
  setNumberSetParam,
  setSimpleParam,
  type AnswerOption,
} from '../../siq/questionModel.js';
import { CheckboxField, NumberField, SelectField, Section, TextField } from '../fields.js';
import { ContentItemsEditor } from '../ContentItemsEditor.js';
import { InfoEditor } from '../InfoEditor.js';
import { NumberSetEditor } from '../NumberSetEditor.js';
import { StringList } from '../StringList.js';

// {value, key} pairs keep the i18n keys as literals so typed `t()` accepts them
// without dynamic-key casts.
const QUESTION_TYPE_OPTIONS = [
  { value: QuestionTypes.Default, key: 'question.types.default' },
  { value: QuestionTypes.Simple, key: 'question.types.simple' },
  { value: QuestionTypes.Stake, key: 'question.types.stake' },
  { value: QuestionTypes.StakeAll, key: 'question.types.stakeAll' },
  { value: QuestionTypes.Secret, key: 'question.types.secret' },
  { value: QuestionTypes.SecretPublicPrice, key: 'question.types.secretPublicPrice' },
  { value: QuestionTypes.SecretNoQuestion, key: 'question.types.secretNoQuestion' },
  { value: QuestionTypes.NoRisk, key: 'question.types.noRisk' },
  { value: QuestionTypes.ForAll, key: 'question.types.forAll' },
] as const;

const ANSWER_TYPE_OPTIONS = [
  { value: AnswerTypes.Text, key: 'question.answerTypes.text' },
  { value: AnswerTypes.Number, key: 'question.answerTypes.number' },
  { value: AnswerTypes.Point, key: 'question.answerTypes.point' },
  { value: AnswerTypes.Select, key: 'question.answerTypes.select' },
  { value: AnswerTypes.ManagedByClient, key: 'question.answerTypes.client' },
] as const;

const SELECTION_MODE_OPTIONS = [
  { value: StepParameterValues.SetAnswererSelect_Any, key: 'question.selectionModes.any' },
  {
    value: StepParameterValues.SetAnswererSelect_ExceptCurrent,
    key: 'question.selectionModes.exceptCurrent',
  },
  {
    value: StepParameterValues.SetAnswererSelect_AllPossible,
    key: 'question.selectionModes.allPossible',
  },
  { value: StepParameterValues.SetAnswererSelect_Highest, key: 'question.selectionModes.highest' },
] as const;

interface QuestionEditorProps {
  question: Question;
  round: number;
  theme: number;
  index: number;
}

export function QuestionEditor({ question, round, theme, index }: QuestionEditorProps) {
  const { t } = useTranslation();

  const patch = (recipe: (q: Question) => void): void => {
    editQuestion(round, theme, index, recipe);
  };

  const isEmpty = question.price === INVALID_PRICE;
  const answerType = getSimpleParam(question, QUESTION_PARAM.answerType) ?? AnswerTypes.Text;
  const hasDeviation = answerType === AnswerTypes.Number || answerType === AnswerTypes.Point;
  const hasOptions = answerType === AnswerTypes.Select;
  const shape = questionShape(question.typeName);
  const answerItems = getContentItems(question, QUESTION_PARAM.answer);
  const hasAnswerScreen = question.parameters.has(QUESTION_PARAM.answer);
  const answerDuration = Number(getSimpleParam(question, QUESTION_PARAM.answerDuration) ?? '0');

  return (
    <div className="editor">
      <h2>{t('question.heading')}</h2>

      <Section title={t('question.heading')}>
        <div className="field-row">
          <NumberField
            label={t('question.price')}
            value={isEmpty ? 0 : question.price}
            min={0}
            onCommit={(price) => {
              patch((q) => {
                q.price = price;
              });
            }}
          />
          <SelectField
            label={t('question.type')}
            value={question.typeName}
            options={QUESTION_TYPE_OPTIONS.map((option) => ({
              value: option.value,
              label: t(option.key),
            }))}
            onChange={(typeName) => {
              patch((q) => {
                q.typeName = typeName;
              });
            }}
          />
        </div>
        <CheckboxField
          label={t('question.markEmpty')}
          checked={isEmpty}
          onChange={(checked) => {
            patch((q) => {
              q.price = checked ? INVALID_PRICE : 100;
            });
          }}
        />
      </Section>

      {!isEmpty && (
        <>
          <Section title={t('question.body')}>
            <ContentItemsEditor
              items={getContentItems(question, QUESTION_PARAM.body)}
              onChange={(items) => {
                patch((q) => {
                  setContentItems(q, QUESTION_PARAM.body, items);
                });
              }}
            />
          </Section>

          <Section title={t('question.answerType')}>
            <SelectField
              label={t('question.answerType')}
              value={answerType}
              options={ANSWER_TYPE_OPTIONS.map((option) => ({
                value: option.value,
                label: t(option.key),
              }))}
              onChange={(value) => {
                patch((q) => {
                  setSimpleParam(
                    q,
                    QUESTION_PARAM.answerType,
                    value === AnswerTypes.Text ? '' : value,
                  );
                });
              }}
            />
            {hasDeviation && (
              <NumberField
                label={t('question.answerDeviation')}
                value={Number(getSimpleParam(question, QUESTION_PARAM.answerDeviation) ?? '0')}
                min={0}
                onCommit={(value) => {
                  patch((q) => {
                    setSimpleParam(
                      q,
                      QUESTION_PARAM.answerDeviation,
                      value > 0 ? String(value) : '',
                    );
                  });
                }}
              />
            )}
            {hasOptions && (
              <AnswerOptionsEditor
                options={getAnswerOptions(question)}
                onChange={(options) => {
                  patch((q) => {
                    setAnswerOptions(q, options);
                  });
                }}
              />
            )}
            <NumberField
              label={t('question.answerDuration')}
              value={answerDuration}
              min={0}
              onCommit={(value) => {
                patch((q) => {
                  setSimpleParam(q, QUESTION_PARAM.answerDuration, value > 0 ? String(value) : '');
                });
              }}
            />
          </Section>

          {(shape.priceRange || shape.theme || shape.selectionMode) && (
            <Section title={t('question.typeSpecific')}>
              {shape.priceRange && (
                <NumberSetEditor
                  label={t('question.priceRange')}
                  value={getNumberSetParam(question, QUESTION_PARAM.price)}
                  onChange={(value) => {
                    patch((q) => {
                      setNumberSetParam(q, QUESTION_PARAM.price, value);
                    });
                  }}
                />
              )}
              {shape.theme && (
                <TextField
                  label={t('question.announcedTheme')}
                  value={getSimpleParam(question, QUESTION_PARAM.announcedTheme) ?? ''}
                  onCommit={(value) => {
                    patch((q) => {
                      setSimpleParam(q, QUESTION_PARAM.announcedTheme, value);
                    });
                  }}
                />
              )}
              {shape.selectionMode && (
                <SelectField
                  label={t('question.selectionMode')}
                  value={getSimpleParam(question, QUESTION_PARAM.selectionMode) ?? ''}
                  options={[
                    { value: '', label: t('common.none') },
                    ...SELECTION_MODE_OPTIONS.map((option) => ({
                      value: option.value,
                      label: t(option.key),
                    })),
                  ]}
                  onChange={(value) => {
                    patch((q) => {
                      setSimpleParam(q, QUESTION_PARAM.selectionMode, value);
                    });
                  }}
                />
              )}
            </Section>
          )}

          <Section title={t('question.answerContent')}>
            {hasAnswerScreen ? (
              <ContentItemsEditor
                items={answerItems}
                onChange={(items) => {
                  patch((q) => {
                    setContentItems(q, QUESTION_PARAM.answer, items);
                  });
                }}
              />
            ) : (
              <button
                type="button"
                className="ghost-button"
                onClick={() => {
                  patch((q) => {
                    setContentItems(q, QUESTION_PARAM.answer, [
                      createContentItem(ContentTypes.Text),
                    ]);
                  });
                }}
              >
                + {t('question.answerContentToggle')}
              </button>
            )}
          </Section>

          <Section title={t('question.right')}>
            <StringList
              label={t('question.right')}
              values={question.right}
              addLabel={t('question.addRight')}
              placeholder={t('question.answerPlaceholder')}
              removeLabel={t('common.remove')}
              onChange={(values) => {
                patch((q) => {
                  q.right = values;
                });
              }}
            />
            <StringList
              label={t('question.wrong')}
              values={question.wrong}
              addLabel={t('question.addWrong')}
              placeholder={t('question.answerPlaceholder')}
              removeLabel={t('common.remove')}
              onChange={(values) => {
                patch((q) => {
                  q.wrong = values;
                });
              }}
            />
          </Section>
        </>
      )}

      <Section title={t('info.authors')}>
        <InfoEditor
          info={question.info}
          patch={(recipe) => {
            patch((q) => {
              recipe(q.info);
            });
          }}
        />
      </Section>
    </div>
  );
}

/** Select-type answer options: a labelled list of single-text-item options. */
function AnswerOptionsEditor({
  options,
  onChange,
}: {
  options: AnswerOption[];
  onChange: (options: AnswerOption[]) => void;
}) {
  const { t } = useTranslation();

  const optionText = (option: AnswerOption): string =>
    option.items.find((item) => item.type === ContentTypes.Text)?.value ?? '';

  return (
    <div className="answer-options">
      <span className="field-label">{t('question.answerOptions')}</span>
      {options.map((option, index) => (
        <div className="string-row" key={option.label}>
          <span className="option-label">{option.label}</span>
          <input
            type="text"
            defaultValue={optionText(option)}
            spellCheck
            onBlur={(e) => {
              const value = e.target.value;
              const copy = options.map((o) => ({ ...o }));
              const text = createContentItem(ContentTypes.Text, value);
              const target = copy[index];
              if (target !== undefined) target.items = [text];
              onChange(copy);
            }}
          />
          <button
            type="button"
            className="icon-button"
            title={t('common.remove')}
            onClick={() => {
              onChange(options.filter((_, i) => i !== index));
            }}
          >
            ✕
          </button>
        </div>
      ))}
      <button
        type="button"
        className="ghost-button add-row"
        onClick={() => {
          onChange([...options, { label: nextOptionLabel(options), items: [] }]);
        }}
      >
        + {t('question.addOption')}
      </button>
    </div>
  );
}
