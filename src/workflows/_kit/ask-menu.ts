import type { MainMenuItem, OutboundMessage } from '../../domain/message.js';

type Menu = Extract<OutboundMessage, { kind: 'menu' }>;
type Page = { start: number; count: number };

/** Builds page boundaries once so navigation never pushes the list past ten rows. */
function pages(length: number): Page[] {
  if (length <= 8) return [{ start: 0, count: length }];
  const result: Page[] = [{ start: 0, count: 7 }];
  let start = 7;
  while (start < length) {
    const remaining = length - start;
    const count = remaining <= 7 ? remaining : 6;
    result.push({ start, count });
    start += count;
  }
  return result;
}

/** Pure menu renderer and selection resolver; callers persist the items and page in graph state. */
export function askMenu(
  items: MainMenuItem[],
  page: number,
  selectedId?: string,
): { menu: Menu; page: number; choice: string | null } {
  const boundaries = pages(items.length);
  const current = Number.isInteger(page)
    ? Math.max(0, Math.min(page, boundaries.length - 1))
    : 0;
  const visible = boundaries[current]!;
  const choices = items.slice(visible.start, visible.start + visible.count);
  const displayedIds = new Set(choices.map((item) => `item:${item.keyword}`));
  let choice: string | null = null;
  let nextPage = current;
  const selection = selectedId?.replace(/^\d+\.\s*/, '').trim();
  const normalized = selection?.toLocaleLowerCase();
  if (normalized === 'asesor' || normalized === 'salir') {
    choice = normalized;
  } else if (selectedId === 'previous' && current > 0) {
    nextPage = current - 1;
  } else if (selectedId === 'next' && current < boundaries.length - 1) {
    nextPage = current + 1;
  } else if (selection && displayedIds.has(selection)) {
    choice = selection.slice('item:'.length);
  } else if (normalized) {
    choice = choices.find((item) => item.title.trim().toLocaleLowerCase() === normalized)?.keyword ?? null;
  }

  const next = boundaries[nextPage]!;
  const options: Menu['options'] = [];
  for (const item of items.slice(next.start, next.start + next.count)) {
    options.push({ id: `item:${item.keyword}`, title: item.title });
  }
  options.push({ id: 'asesor', title: 'Asesor' });
  if (nextPage > 0) options.push({ id: 'previous', title: 'Anterior' });
  if (nextPage < boundaries.length - 1)
    options.push({ id: 'next', title: 'Siguiente' });
  options.push({ id: 'salir', title: 'Salir' });
  return {
    menu: { kind: 'menu', text: 'Selecciona una opción para continuar:', options },
    page: nextPage,
    choice,
  };
}
