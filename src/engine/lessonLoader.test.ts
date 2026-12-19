import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildLessonUrl } from './lessonLoader';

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
