import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';

const dom = new JSDOM(
  '<!DOCTYPE html><html><body><button id="trigger">Destroy Active Universe</button><div id="root"></div></body></html>',
  { pretendToBeVisual: true },
);

const g = globalThis as Record<string, unknown>;
g.window = dom.window;
g.document = dom.window.document;
g.HTMLElement = dom.window.HTMLElement;
g.SVGElement = dom.window.SVGElement;
g.Element = dom.window.Element;
g.Node = dom.window.Node;
g.KeyboardEvent = dom.window.KeyboardEvent;
g.MouseEvent = dom.window.MouseEvent;
g.Event = dom.window.Event;
g.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
g.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
g.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
g.IS_REACT_ACT_ENVIRONMENT = true;

async function run() {
  const { ConfirmModal } = await import('./ConfirmModal');

  const trigger = document.getElementById('trigger') as HTMLButtonElement;
  trigger.focus();

  const container = document.getElementById('root')!;
  const root = createRoot(container);

  let confirmed = 0;
  let cancelled = 0;
  let altCancelled = 0;

  const renderModal = async (
    isOpen: boolean,
    opts?: {
      onCancel?: () => void;
      onConfirm?: () => void;
      title?: string;
      description?: string;
      confirmLabel?: string;
      cancelLabel?: string;
    },
  ) => {
    await act(async () => {
      root.render(
        React.createElement(ConfirmModal, {
          isOpen,
          title: opts?.title ?? 'Collapse active Universe system?',
          description:
            opts?.description ??
            'This will permanently clear 3 orbiting bodies from "Centauri Nexus" and reset it to a single Yellow Star. This action cannot be undone.',
          confirmLabel: opts?.confirmLabel ?? 'Collapse system',
          cancelLabel: opts?.cancelLabel ?? 'Keep system',
          variant: 'danger',
          onConfirm: opts?.onConfirm ?? (() => { confirmed++; }),
          onCancel: opts?.onCancel ?? (() => { cancelled++; }),
        }),
      );
    });
  };

  // 1. Open dialog & verify ARIA + responsive classes + z-index above CosmicGame modals
  await renderModal(true);
  const dialog = document.querySelector('[role="alertdialog"]') as HTMLElement | null;
  assert.ok(dialog, 'Expected role="alertdialog"');
  assert.equal(dialog.getAttribute('aria-modal'), 'true');

  const labelId = dialog.getAttribute('aria-labelledby');
  const descId = dialog.getAttribute('aria-describedby');
  assert.ok(labelId && document.getElementById(labelId)?.textContent?.includes('Collapse active Universe'));
  assert.ok(descId && document.getElementById(descId)?.textContent?.includes('Centauri Nexus'));

  const backdrop = dialog.parentElement!;
  assert.ok(backdrop.className.includes('z-[2700]'), 'Expected modal above CosmicGame overlays');

  const buttons = Array.from(dialog.querySelectorAll('button'));
  assert.equal(buttons.length, 3, 'Expected close, cancel, and confirm buttons');
  const [closeBtn, cancelBtn, confirmBtn] = buttons;

  const footer = cancelBtn.parentElement!;
  assert.ok(footer.className.includes('flex-col-reverse'));
  assert.ok(footer.className.includes('sm:flex-row'));
  for (const btn of [cancelBtn, confirmBtn]) {
    assert.ok(btn.className.includes('w-full'));
    assert.ok(btn.className.includes('sm:w-auto'));
    assert.ok(btn.className.includes('min-h-[44px]'));
  }
  console.log('PASS renders accessible responsive alertdialog above CosmicGame overlays');

  // 2. Initial focus lands safely on Cancel
  assert.equal(document.activeElement, cancelBtn, 'Initial focus must land on Cancel');
  console.log('PASS initial focus lands on safe Cancel button');

  // 3. Focus trap wraps Tab and Shift+Tab
  confirmBtn.focus();
  await act(async () => {
    confirmBtn.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
  });
  assert.equal(document.activeElement, closeBtn, 'Tab must wrap from last to first button');

  await act(async () => {
    closeBtn.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
  });
  assert.equal(document.activeElement, confirmBtn, 'Shift+Tab must wrap from first to last button');
  console.log('PASS focus trap wraps Tab and Shift+Tab');

  // 4. Parent re-render with inline onCancel does not steal focus, and Escape uses latest callback
  await renderModal(true, { onCancel: () => { altCancelled++; } });
  assert.equal(document.activeElement, confirmBtn, 'Re-render with new onCancel must not steal focus');
  assert.equal(document.body.style.overflow, 'hidden', 'Body scroll must lock while open');

  await act(async () => {
    document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  });
  assert.equal(altCancelled, 1);
  assert.equal(cancelled, 0);
  assert.equal(confirmed, 0);
  console.log('PASS Escape invokes latest cancel callback without stealing focus');

  // 5. Clicking inside dialog does not cancel; clicking backdrop cancels
  await act(async () => {
    dialog.click();
  });
  assert.equal(altCancelled, 1);
  await act(async () => {
    backdrop.click();
  });
  assert.equal(altCancelled, 2);
  assert.equal(confirmed, 0);
  console.log('PASS backdrop click cancels while inner dialog clicks are ignored');

  // 6. Double-clicking Confirm only triggers onConfirm once per open session
  await act(async () => {
    confirmBtn.click();
    confirmBtn.click();
  });
  assert.equal(confirmed, 1, 'Repeated Confirm clicks must only invoke onConfirm once');
  console.log('PASS repeated Confirm clicks only execute destructive action once');

  // 7. Closing restores body scroll and focus to original trigger
  await renderModal(false);
  assert.notEqual(document.body.style.overflow, 'hidden');
  assert.equal(document.activeElement, trigger, 'Focus must restore to trigger on close');
  console.log('PASS closing restores focus and body scroll');

  // 8. Reopening resets confirm guard so an intentional future action works once
  await renderModal(true);
  const reopenedButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button'));
  const reopenedConfirm = reopenedButtons[2];
  await act(async () => {
    reopenedConfirm.click();
    reopenedConfirm.click();
  });
  assert.equal(confirmed, 2, 'Reopened modal must allow exactly one new confirmation');
  await renderModal(false);
  console.log('PASS reopening modal resets confirmation guard cleanly');

  // 9. Verify CosmicGame wires ConfirmModal for collapse flow with no native confirm()
  const cosmicSource = readFileSync(resolve(process.cwd(), 'src/components/CosmicGame.tsx'), 'utf8');
  assert.ok(!/\b(?:window\.)?confirm\s*\(/.test(cosmicSource), 'CosmicGame.tsx must not call native confirm()');
  assert.ok(cosmicSource.includes("import { ConfirmModal } from './ConfirmModal';"));
  assert.ok(cosmicSource.includes('isOpen={isCollapseModalOpen}'));
  assert.ok(cosmicSource.includes('disabled={isCollapseModalOpen}'));
  assert.ok(cosmicSource.includes('Collapse active Universe system?'));
  console.log('PASS CosmicGame uses ConfirmModal for collapse flow with disabled trigger guard');

  await act(async () => {
    root.unmount();
  });

  console.log('All 9 ConfirmModal and collapse-flow tests passed.');
}

run().catch((err) => {
  console.error('FAIL ConfirmModal.test.ts:', err);
  process.exit(1);
});
