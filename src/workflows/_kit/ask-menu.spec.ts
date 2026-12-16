import type { MainMenuItem } from '../../domain/message.js';
import { askMenu } from './ask-menu.js';

const items: MainMenuItem[] = Array.from({ length: 16 }, (_, i) => ({
  title: `Opción ${i + 1}`,
  order: i + 1,
  keyword: `KEY_${i + 1}`,
}));

describe('askMenu', () => {
  it('keeps fixed rows at the edges and navigation inside ten rows on each page', () => {
    const first = askMenu(items, 0);
    expect(first.menu.options.map((x) => x.title)).toEqual([
      'Opción 1', 'Opción 2', 'Opción 3', 'Opción 4',
      'Opción 5', 'Opción 6', 'Opción 7', 'Asesor', 'Siguiente', 'Salir',
    ]);
    const middle = askMenu(items, 1);
    expect(middle.menu.options.map((x) => x.title)).toEqual([
      'Opción 8', 'Opción 9', 'Opción 10',
      'Opción 11', 'Opción 12', 'Opción 13', 'Asesor', 'Anterior', 'Siguiente', 'Salir',
    ]);
    const last = askMenu(items, 2);
    expect(last.menu.options.map((x) => x.title)).toEqual([
      'Opción 14', 'Opción 15', 'Opción 16', 'Asesor', 'Anterior', 'Salir',
    ]);
    expect(askMenu(items.slice(0, 8), 0).menu.options).toHaveLength(10);
  });

  it('selects stable keywords on the displayed page and rejects stale or forged ids', () => {
    expect(askMenu(items, 1, 'item:KEY_8').choice).toBe('KEY_8');
    expect(askMenu(items, 0, 'item:KEY_8').choice).toBeNull();
    expect(askMenu(items, 1, 'item:FAKE').choice).toBeNull();
    expect(askMenu(items, 0, 'previous').page).toBe(0);
    expect(askMenu(items, 0, 'next').page).toBe(1);
    expect(askMenu(items, 1, 'previous').page).toBe(0);
    expect(askMenu(items, 2, 'next').page).toBe(2);
  });

  it('clamps a stale page when the menu shrinks, and exposes the static choices', () => {
    expect(askMenu(items.slice(0, 2), 10).page).toBe(0);
    expect(askMenu(items, 1, 'asesor').choice).toBe('asesor');
    expect(askMenu(items, 1, 'salir').choice).toBe('salir');
  });

  it('recognizes numbered titles case-insensitively without treating invented titles as choices', () => {
    expect(askMenu(items, 0, '3. opción 3').choice).toBe('KEY_3');
    expect(askMenu(items, 0, '3. unknown').choice).toBeNull();
    expect(askMenu(items, 0).menu.text).toBe('Selecciona una opción para continuar:');
    expect(askMenu(items, 0, 'Asesor').choice).toBe('asesor');
    expect(askMenu(items, 0, 'Salir').choice).toBe('salir');
  });
});
