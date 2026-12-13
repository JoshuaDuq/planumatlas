// Real-DOM checks for `whenFree` in Chromium: a modal <dialog> and a focused text field hold it.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { whenFree } from './when-free.ts';

let host: HTMLElement;
beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'));
  host.innerHTML = `<dialog><button type="button">Close</button></dialog>
    <input type="search" aria-label="Search"><input type="text" aria-label="Name">
    <input type="range" aria-label="Cut"><button type="button">Open</button>`;
});
afterEach(() => host.remove());

const get = <T extends Element>(selector: string) => host.querySelector<T>(selector)!;
// Past the task `whenFree` schedules after a focus or close event.
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

test('acts at once where no dialog is open and no field has focus, a slider included', () => {
  get<HTMLInputElement>('[type=range]').focus();
  const act = vi.fn();
  whenFree(act);
  expect(act).toHaveBeenCalledOnce();
});

test('waits while a modal dialog is open, and acts once it closes', async () => {
  const dialog = get<HTMLDialogElement>('dialog');
  dialog.showModal();
  // Focus left on the page, as after a click on the dialog's text: only the close is heard.
  (document.activeElement as HTMLElement).blur();
  const act = vi.fn();
  whenFree(act);
  await settle();
  expect(act).not.toHaveBeenCalled();
  dialog.close();
  await vi.waitFor(() => expect(act).toHaveBeenCalledOnce());
  await settle();
  expect(act).toHaveBeenCalledOnce();
});

test('waits while focus is in a text field, from one field to the next, until it leaves', async () => {
  get<HTMLInputElement>('[type=search]').focus();
  const act = vi.fn();
  whenFree(act);
  get<HTMLInputElement>('[type=text]').focus();
  await settle();
  expect(act).not.toHaveBeenCalled();
  // Left for the page itself, as after a click beside the field: nothing else takes focus.
  get<HTMLInputElement>('[type=text]').blur();
  await vi.waitFor(() => expect(act).toHaveBeenCalledOnce());
});

test('acts as focus next lands, where a field left the page without a focusout', async () => {
  const field = get<HTMLInputElement>('[type=search]');
  field.focus();
  const act = vi.fn();
  whenFree(act);
  // A browser may say nothing as a focused field is removed; Chromium says focusout.
  const silence = (event: Event) => event.stopPropagation();
  window.addEventListener('focusout', silence, { capture: true });
  field.remove();
  window.removeEventListener('focusout', silence, { capture: true });
  await settle();
  expect(act).not.toHaveBeenCalled();
  get<HTMLButtonElement>('body > div > button').focus();
  await vi.waitFor(() => expect(act).toHaveBeenCalledOnce());
});

test('a stopped wait never acts', async () => {
  const dialog = get<HTMLDialogElement>('dialog');
  dialog.showModal();
  const act = vi.fn();
  const stop = whenFree(act);
  stop();
  dialog.close();
  await settle();
  expect(act).not.toHaveBeenCalled();
});
