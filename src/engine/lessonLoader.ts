import { CatalogSchema, type Catalog } from '../schema/catalogSchema';
import { LessonSchema, type Lesson } from '../schema/lessonSchema';

/**
 * Строит URL относительно `import.meta.env.BASE_URL`, чтобы запросы
 * работали и в корне (`/`), и при деплое в подкаталог (`/phys/`).
 */
export function buildLessonUrl(path: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const normalizedPath = path.startsWith('/') ? path.slice(1) : path;
  return `${normalizedBase}${normalizedPath}`;
}

export async function fetchCatalog(signal?: AbortSignal): Promise<Catalog> {
  const url = buildLessonUrl('lessons/index.json');
  const response = await fetch(url, { signal });

  if (!response.ok) {
    throw new Error(
      `Не удалось загрузить каталог курса (HTTP ${response.status})`,
    );
  }

  const raw: unknown = await response.json();
  const parsed = CatalogSchema.safeParse(raw);

  if (!parsed.success) {
    throw new Error('Некорректный формат каталога курса index.json');
  }

  return parsed.data;
}

export async function fetchLessonById(
  lessonId: string,
  signal?: AbortSignal,
): Promise<Lesson> {
  const safeId = encodeURIComponent(lessonId);
  const url = buildLessonUrl(`lessons/${safeId}.json`);
  const response = await fetch(url, { signal });

  if (!response.ok) {
    throw new Error(
      `Не удалось загрузить урок «${lessonId}» (HTTP ${response.status})`,
    );
  }

  const raw: unknown = await response.json();
  const parsed = LessonSchema.safeParse(raw);

  if (!parsed.success) {
    throw new Error(`Некорректный формат урока «${lessonId}»`);
  }

  return parsed.data;
}
