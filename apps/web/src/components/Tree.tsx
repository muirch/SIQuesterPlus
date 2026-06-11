/**
 * Hierarchy navigator: package → rounds → themes → questions. Selecting a node
 * focuses its editor; per-node buttons add/duplicate/delete/reorder via the
 * structure actions (each one undoable). Rounds and themes are collapsible.
 */
import { INVALID_PRICE, type SiqPackage } from '@siquesterplus/core';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useEditor } from '../state/store.js';
import {
  addQuestion,
  addRound,
  addTheme,
  cloneQuestion,
  cloneRound,
  cloneTheme,
  deleteQuestion,
  deleteRound,
  deleteTheme,
  moveQuestion,
  moveRound,
  moveTheme,
} from '../state/structure.js';
import type { Selection } from '../state/selection.js';

function key(round: number, theme?: number): string {
  return theme === undefined ? `r${String(round)}` : `r${String(round)}t${String(theme)}`;
}

export function Tree({ pkg }: { pkg: SiqPackage }) {
  const { t } = useTranslation();
  const selection = useEditor((s) => s.selection);
  const select = useEditor((s) => s.select);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  // auto-expand the path to the current selection
  useEffect(() => {
    if (selection.kind === 'theme' || selection.kind === 'question') {
      setExpanded((prev) => {
        const next = new Set(prev);
        next.add(key(selection.round));
        if (selection.kind === 'question') next.add(key(selection.round, selection.theme));
        return next;
      });
    } else if (selection.kind === 'round') {
      setExpanded((prev) => new Set(prev).add(key(selection.round)));
    }
  }, [selection]);

  const toggle = (id: string): void => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const isActive = (s: Selection): boolean => JSON.stringify(s) === JSON.stringify(selection);

  return (
    <nav className="flex h-full flex-col overflow-y-auto p-2 text-sm">
      <Row
        depth={0}
        label={pkg.name === '' ? t('tree.package') : pkg.name}
        icon="📦"
        active={isActive({ kind: 'package' })}
        onSelect={() => {
          select({ kind: 'package' });
        }}
      />

      {pkg.rounds.map((round, r) => {
        const roundKey = key(r);
        const open = expanded.has(roundKey);
        return (
          <div key={roundKey}>
            <Row
              depth={1}
              label={round.name === '' ? t('tree.untitledRound') : round.name}
              icon={open ? '▾' : '▸'}
              active={isActive({ kind: 'round', round: r })}
              onSelect={() => {
                select({ kind: 'round', round: r });
              }}
              onToggle={() => {
                toggle(roundKey);
              }}
              actions={
                <>
                  <IconButton
                    title={t('tree.addTheme')}
                    onClick={() => {
                      addTheme(r);
                    }}
                  >
                    +
                  </IconButton>
                  <IconButton
                    title={t('tree.clone')}
                    onClick={() => {
                      cloneRound(r);
                    }}
                  >
                    ⎘
                  </IconButton>
                  <IconButton
                    title={t('tree.moveUp')}
                    onClick={() => {
                      moveRound(r, -1);
                    }}
                  >
                    ↑
                  </IconButton>
                  <IconButton
                    title={t('tree.moveDown')}
                    onClick={() => {
                      moveRound(r, 1);
                    }}
                  >
                    ↓
                  </IconButton>
                  <IconButton
                    title={t('tree.delete')}
                    danger
                    onClick={() => {
                      if (confirm(t('tree.confirmDeleteRound'))) deleteRound(r);
                    }}
                  >
                    ✕
                  </IconButton>
                </>
              }
            />
            {open &&
              round.themes.map((theme, th) => {
                const themeKey = key(r, th);
                const themeOpen = expanded.has(themeKey);
                return (
                  <div key={themeKey}>
                    <Row
                      depth={2}
                      label={theme.name === '' ? t('tree.untitledTheme') : theme.name}
                      icon={themeOpen ? '▾' : '▸'}
                      active={isActive({ kind: 'theme', round: r, theme: th })}
                      onSelect={() => {
                        select({ kind: 'theme', round: r, theme: th });
                      }}
                      onToggle={() => {
                        toggle(themeKey);
                      }}
                      actions={
                        <>
                          <IconButton
                            title={t('tree.addQuestion')}
                            onClick={() => {
                              addQuestion(r, th);
                            }}
                          >
                            +
                          </IconButton>
                          <IconButton
                            title={t('tree.clone')}
                            onClick={() => {
                              cloneTheme(r, th);
                            }}
                          >
                            ⎘
                          </IconButton>
                          <IconButton
                            title={t('tree.moveUp')}
                            onClick={() => {
                              moveTheme(r, th, -1);
                            }}
                          >
                            ↑
                          </IconButton>
                          <IconButton
                            title={t('tree.moveDown')}
                            onClick={() => {
                              moveTheme(r, th, 1);
                            }}
                          >
                            ↓
                          </IconButton>
                          <IconButton
                            title={t('tree.delete')}
                            danger
                            onClick={() => {
                              if (confirm(t('tree.confirmDeleteTheme'))) deleteTheme(r, th);
                            }}
                          >
                            ✕
                          </IconButton>
                        </>
                      }
                    />
                    {themeOpen &&
                      theme.questions.map((question, q) => (
                        <Row
                          key={q}
                          depth={3}
                          label={
                            question.price === INVALID_PRICE
                              ? t('tree.emptyQuestion')
                              : String(question.price)
                          }
                          icon="•"
                          active={isActive({ kind: 'question', round: r, theme: th, question: q })}
                          onSelect={() => {
                            select({ kind: 'question', round: r, theme: th, question: q });
                          }}
                          actions={
                            <>
                              <IconButton
                                title={t('tree.clone')}
                                onClick={() => {
                                  cloneQuestion(r, th, q);
                                }}
                              >
                                ⎘
                              </IconButton>
                              <IconButton
                                title={t('tree.moveUp')}
                                onClick={() => {
                                  moveQuestion(r, th, q, -1);
                                }}
                              >
                                ↑
                              </IconButton>
                              <IconButton
                                title={t('tree.moveDown')}
                                onClick={() => {
                                  moveQuestion(r, th, q, 1);
                                }}
                              >
                                ↓
                              </IconButton>
                              <IconButton
                                title={t('tree.delete')}
                                danger
                                onClick={() => {
                                  if (confirm(t('tree.confirmDeleteQuestion')))
                                    deleteQuestion(r, th, q);
                                }}
                              >
                                ✕
                              </IconButton>
                            </>
                          }
                        />
                      ))}
                  </div>
                );
              })}
          </div>
        );
      })}

      <button
        type="button"
        className="ghost-button mt-2 self-start"
        onClick={() => {
          addRound();
        }}
      >
        + {t('tree.addRound')}
      </button>
    </nav>
  );
}

interface RowProps {
  depth: number;
  label: string;
  icon: string;
  active: boolean;
  onSelect: () => void;
  onToggle?: () => void;
  actions?: ReactNode;
}

function Row({ depth, label, icon, active, onSelect, onToggle, actions }: RowProps) {
  return (
    <div
      className={`group flex items-center gap-1 rounded-md pr-1 ${
        active ? 'bg-sky-100 dark:bg-sky-900/40' : 'hover:bg-slate-200/60 dark:hover:bg-slate-800'
      }`}
      style={{ paddingLeft: `${String(depth * 0.85 + 0.25)}rem` }}
    >
      <span
        className="w-3 shrink-0 cursor-pointer text-center text-xs text-slate-400"
        onClick={(e) => {
          e.stopPropagation();
          if (onToggle !== undefined) onToggle();
          else onSelect();
        }}
      >
        {icon}
      </span>
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center py-1 text-left"
        onClick={onSelect}
      >
        <span className="truncate">{label}</span>
      </button>
      {actions !== undefined && (
        <span className="hidden shrink-0 items-center gap-0.5 group-hover:flex">{actions}</span>
      )}
    </div>
  );
}

function IconButton({
  title,
  onClick,
  danger,
  children,
}: {
  title: string;
  onClick: () => void;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      className={`flex h-6 w-6 items-center justify-center rounded text-xs ${
        danger
          ? 'text-rose-600 hover:bg-rose-100 dark:text-rose-400 dark:hover:bg-rose-900/40'
          : 'text-slate-500 hover:bg-slate-300 dark:text-slate-400 dark:hover:bg-slate-700'
      }`}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {children}
    </button>
  );
}
