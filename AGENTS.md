# AGENTS.md — Physics PWA MVP

## Цель проекта
Офлайн-first PWA-приложение для наглядного изучения физики на мобильных экранах: короткие пошаговые карточки, кликабельные формулы, интерактивные Canvas-симуляции и параметрические задачи.

## Стек (менять запрещено)
- Vite + TypeScript (strict: true) + React (или Preact)
- Tailwind CSS
- KaTeX (локальные шрифты в бандле, без CDN)
- expr-eval (вычисление формул из JSON; eval() и new Function() запрещены)
- Zod (валидация JSON-уроков) + Vitest (автотесты)
- vite-plugin-pwa (Workbox) + idb-keyval (IndexedDB)

## Архитектурные инварианты
1. Data-Driven: весь учебный контент хранится в `public/lessons/*.json`, логика плеера не завязана на конкретный урок.
2. Безопасность KaTeX: включать `trust: (ctx) => ctx.command === '\\htmlClass'`, никогда не ставить `trust: true`.
3. Canvas 2D: обязателен учёт `window.devicePixelRatio` и ограничение шага времени `dt = Math.min(rawDt, 0.05)`.
4. Мобильный UX: ввод чисел через `type="text" inputmode="decimal"` с нормализацией `,` -> `.`. Интерфейс проектировать mobile-first (ширина 375–430 px).
5. Надёжность: каждая задача или изменение схемы сопровождается unit-тестами.
6. Темы и Canvas: все новые Canvas-сцены обязаны использовать `getCanvasPalette(theme)` (и `getReadableColor` для акцентных цветов из `lesson.symbols`) из `src/sims/canvasTheme.ts` и не хардкодить цвета фона, текста, осей или сетки.
7. Безопасные имена переменных `expr-eval`: запрещено использовать зарезервированные имена `expr-eval` (`E`, `PI`, `gamma`, `min`, `max`, `log`, `abs`, `length` и др.) как ключи в `params`, `constants`, `intermediates`, `initialParams` / `initialState`, `controls` и `liveOutputs`.

## Протокол завершения шага
Перед отчётом обязательно выполни (в Windows PowerShell используется `npm.cmd`, так как выполнение `npm.ps1` может быть заблокировано политикой):
1. `npm.cmd run test` — все тесты проходят.
2. `npm.cmd run build` — сборка без ошибок TypeScript.
3. Кратко перечисли созданные/изменённые файлы и команды проверки.