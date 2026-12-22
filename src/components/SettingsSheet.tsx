import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  exportProgressJson,
  importProgressJson,
  type ProgressData,
} from '../engine/progressStore';

interface SettingsSheetProps {
  progress: ProgressData;
  onClose: () => void;
  onProgressImported: (progress: ProgressData) => void;
}

export function SettingsSheet({
  progress,
  onClose,
  onProgressImported,
}: SettingsSheetProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const completedCount = Object.values(progress.lessons).filter(
    (entry) => entry.status === 'completed',
  ).length;
  const srsCount = Object.keys(progress.srsQueue).length;

  const handleExport = async () => {
    try {
      await exportProgressJson();
      setStatusMessage({
        kind: 'success',
        text: 'Файл резервной копии прогресса сформирован.',
      });
    } catch {
      setStatusMessage({
        kind: 'error',
        text: 'Не удалось экспортировать прогресс.',
      });
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    try {
      const restored = await importProgressJson(file);
      onProgressImported(restored);
      setStatusMessage({
        kind: 'success',
        text: 'Прогресс успешно восстановлен из файла.',
      });
    } catch (error: unknown) {
      setStatusMessage({
        kind: 'error',
        text:
          error instanceof Error
            ? error.message
            : 'Ошибка импорта файла прогресса.',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 backdrop-blur-[2px]"
      onClick={onClose}
      data-testid="settings-sheet-backdrop"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-sheet-title"
        className="safe-bottom safe-x w-full max-w-md rounded-t-3xl border-t border-slate-200 bg-white pt-3 shadow-2xl dark:border-slate-700/80 dark:bg-slate-900"
        onClick={(event) => event.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700"
        />

        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="settings-sheet-title"
              className="text-base font-semibold text-slate-900 dark:text-white"
            >
              Экспорт / Импорт прогресса
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Пройдено уроков: {completedCount} • В очереди SRS: {srsCount}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть настройки"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-slate-100 text-slate-600 transition hover:bg-slate-200 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
          >
            <svg
              aria-hidden="true"
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <p className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-300">
          В iOS Safari хранилище браузера может очищаться после долгого перерыва.
          Сохраняй резервную копию `.json`, чтобы не потерять прогресс и
          расписание повторений.
        </p>

        <div className="mt-4 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="w-full rounded-xl bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
          >
            Экспортировать прогресс (.json)
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-sm font-medium text-slate-800 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            Импортировать прогресс (.json)
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="sr-only"
            data-testid="progress-import-input"
          />
        </div>

        {statusMessage ? (
          <div
            role="status"
            aria-live="polite"
            className={`mt-3 rounded-xl border px-3 py-2 text-xs ${
              statusMessage.kind === 'success'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/40 dark:text-emerald-200'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:border-rose-400/40 dark:text-rose-200'
            }`}
          >
            {statusMessage.text}
          </div>
        ) : null}
      </div>
    </div>
  );
}
