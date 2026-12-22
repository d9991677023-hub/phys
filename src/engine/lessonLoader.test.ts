import { afterEach, describe, expect, it, vi } from 'vitest';
import indexJson from '../../public/lessons/index.json';
import { buildLessonUrl, fetchCatalog, fetchLessonById } from './lessonLoader';

describe('buildLessonUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('uses root path when BASE_URL is /', () => {
    vi.stubEnv('BASE_URL', '/');
    expect(buildLessonUrl('lessons/index.json')).toBe('/lessons/index.json');
    expect(buildLessonUrl('/lessons/newtons-second-law.json')).toBe(
      '/lessons/newtons-second-law.json',
    );
  });

  it('prefixes path cleanly when BASE_URL is /phys/ or /phys', () => {
    vi.stubEnv('BASE_URL', '/phys/');
    expect(buildLessonUrl('lessons/index.json')).toBe(
      '/phys/lessons/index.json',
    );
    expect(buildLessonUrl('/lessons/projectile-motion.json')).toBe(
      '/phys/lessons/projectile-motion.json',
    );

    vi.stubEnv('BASE_URL', '/phys');
    expect(buildLessonUrl('lessons/index.json')).toBe(
      '/phys/lessons/index.json',
    );
  });
});

describe('fetchCatalog / fetchLessonById', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('requests the catalog and lessons under BASE_URL (GitHub Pages /phys/)', async () => {
    vi.stubEnv('BASE_URL', '/phys/');
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/phys/lessons/index.json') {
        return { ok: true, json: async () => indexJson };
      }
      return { ok: false, status: 404 };
    });
    vi.stubGlobal('fetch', fetchMock);

    const catalog = await fetchCatalog();
    expect(catalog.modules.length).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledWith('/phys/lessons/index.json', {
      signal: undefined,
    });

    await expect(fetchLessonById('mech-01')).rejects.toThrow(/HTTP 404/);
    expect(fetchMock).toHaveBeenLastCalledWith('/phys/lessons/mech-01.json', {
      signal: undefined,
    });
  });

  it('rejects a catalog in the old flat format', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ lessons: [{ id: 'x', title: 'X' }] }),
      })),
    );

    await expect(fetchCatalog()).rejects.toThrow(/каталога курса/);
  });
});
