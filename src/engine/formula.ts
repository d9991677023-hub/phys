import katex, { type TrustContext } from 'katex';
import type { SymbolDef } from '../schema/lessonSchema';

export const SYMBOL_CLASS_PREFIX = 'sym-';

export function isTrustedKatexCommand(ctx: TrustContext): boolean {
  return ctx.command === '\\htmlClass';
}

export function renderFormulaHtml(
  latex: string,
  options?: { displayMode?: boolean },
): string {
  return katex.renderToString(latex, {
    displayMode: options?.displayMode ?? true,
    throwOnError: false,
    strict: (errorCode: string) =>
      errorCode === 'htmlExtension' ? 'ignore' : 'warn',
    trust: isTrustedKatexCommand,
  });
}

function escapeCssIdentifier(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replace(/[^a-zA-Z0-9_-]/g, '\\$&');
}

export function decorateSymbolElements(
  container: HTMLElement,
  symbols: Record<string, SymbolDef>,
): string[] {
  const matchedKeys: string[] = [];

  for (const [key, sym] of Object.entries(symbols)) {
    const className = `${SYMBOL_CLASS_PREFIX}${key}`;
    const elements = container.querySelectorAll<HTMLElement>(
      `.${escapeCssIdentifier(className)}`,
    );

    if (elements.length === 0) {
      continue;
    }

    matchedKeys.push(key);

    for (const el of elements) {
      el.style.color = sym.color;
      el.style.setProperty('--sym-color', sym.color);
      el.classList.add('formula-symbol-interactive');
      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', '0');
      el.setAttribute('data-symbol-key', key);
      el.setAttribute('aria-label', `${sym.name} (${sym.unit})`);
    }
  }

  return matchedKeys;
}

export function extractSymbolKeyFromElement(
  target: EventTarget | null,
  container: HTMLElement | null,
  symbols: Record<string, SymbolDef>,
): string | null {
  if (!container || !(target instanceof Element)) {
    return null;
  }

  let current: Element | null = target;

  while (current && current !== container) {
    for (const cls of Array.from(current.classList)) {
      if (!cls.startsWith(SYMBOL_CLASS_PREFIX)) {
        continue;
      }

      const key = cls.slice(SYMBOL_CLASS_PREFIX.length);
      if (Object.prototype.hasOwnProperty.call(symbols, key)) {
        return key;
      }
    }

    current = current.parentElement;
  }

  return null;
}
