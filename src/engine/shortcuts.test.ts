import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SHORTCUTS, findShortcutConflict, formatShortcut, matchShortcut } from './shortcuts';
import { LOCALE_LABELS, TRANSLATIONS } from '../i18n/translations';
import type { LocaleCode } from '../types/editor';

test('keyboard shortcut matcher resolves tools and modifier combos accurately', () => {
  const brush = matchShortcut({ key: 'b' }, DEFAULT_SHORTCUTS);
  assert.equal(brush?.action, 'tool:brush');

  const undo = matchShortcut({ key: 'z', ctrlKey: true }, DEFAULT_SHORTCUTS);
  assert.equal(undo?.action, 'edit:undo');

  const redo = matchShortcut({ key: 'Z', ctrlKey: true, shiftKey: true }, DEFAULT_SHORTCUTS);
  assert.equal(redo?.action, 'edit:redo');

  const freeTransform = matchShortcut({ key: 't', ctrlKey: true }, DEFAULT_SHORTCUTS);
  assert.equal(freeTransform?.action, 'edit:free-transform');

  const actualPixels = matchShortcut({ key: '1', ctrlKey: true }, DEFAULT_SHORTCUTS);
  assert.equal(actualPixels?.action, 'view:actual-pixels');

  const pathSelect = matchShortcut({ key: 'a' }, DEFAULT_SHORTCUTS);
  assert.equal(pathSelect?.action, 'tool:path-select');

  const smudge = matchShortcut({ key: 'R', shiftKey: true }, DEFAULT_SHORTCUTS);
  assert.equal(smudge?.action, 'tool:smudge');

  const burn = matchShortcut({ key: 'O', shiftKey: true }, DEFAULT_SHORTCUTS);
  assert.equal(burn?.action, 'tool:burn');

  const hardnessUp = matchShortcut({ key: '}', shiftKey: true }, DEFAULT_SHORTCUTS);
  assert.equal(hardnessUp?.action, 'brush:harder');

  assert.equal(formatShortcut({ key: 'e', ctrl: true, shift: true }), 'Ctrl+Shift+E');
});

test('shortcut conflict detector identifies collisions without flagging self', () => {
  const conflict = findShortcutConflict(DEFAULT_SHORTCUTS, 'tool:eraser', { key: 'b' });
  assert.equal(conflict?.action, 'tool:brush');

  const selfOk = findShortcutConflict(DEFAULT_SHORTCUTS, 'tool:brush', { key: 'b' });
  assert.equal(selfOk, null);
});

test('all 6 locales provide complete translation bundles with non-empty strings', () => {
  const codes = Object.keys(LOCALE_LABELS) as LocaleCode[];
  assert.equal(codes.length, 6);
  const enMenuKeys = Object.keys(TRANSLATIONS.en.menu);
  const enPanelKeys = Object.keys(TRANSLATIONS.en.panels);

  for (const code of codes) {
    const bundle = TRANSLATIONS[code];
    assert.ok(bundle, `Missing bundle for ${code}`);
    for (const k of enMenuKeys) {
      assert.ok((bundle.menu as Record<string, string>)[k]?.length > 0, `Empty menu.${k} in ${code}`);
    }
    for (const k of enPanelKeys) {
      assert.ok((bundle.panels as Record<string, string>)[k]?.length > 0, `Empty panels.${k} in ${code}`);
    }
  }
});
