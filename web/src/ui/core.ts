// The small UI kernel: state, drawing, sheets and event routing.
import { today } from '../dates';
import { saveFailed } from '../db';

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export const S = {
  tab: 'today' as 'today' | 'library' | 'plan' | 'more' | 'weights',
  date: today(),
  q: '', f: {} as Record<string, any>,
  planWeek: null as number | null,
  wt: null as null | { date: string; routine: string; open: number | null },
};
type Handler = (v: string, el: HTMLElement) => void;
export const views: Record<string, () => string> = {};
export const actions: Record<string, Handler> = {};
export const inputs: Record<string, Handler> = {};
export const forms: Record<string, (data: Record<string, string>, form: HTMLFormElement) => void> = {};
export const ticks: (() => void)[] = [];

const TABS = [['today', 'Today'], ['library', 'Library'], ['plan', 'Plan'], ['more', 'More']] as const;
export function render(top = false) {
  $('app').innerHTML = (saveFailed ? '<p class="alert">Could not save to this phone. Free some storage, then try again.</p>' : '') + views[S.tab]();
  $('app').dataset.tab = S.tab;
  const on = S.tab === 'weights' ? 'today' : S.tab;
  $('nav').innerHTML = TABS.map(([k, n]) => `<button data-a="tab" data-v="${k}"${on === k ? ' aria-current="page"' : ''}>${n}</button>`).join('');
  if (top) scrollTo(0, 0);
  ticks.forEach(t => t());
}

let locked = false;
export function sheet(html: string, o: { locked?: boolean; close?: string } = {}) {
  const d = $<HTMLDialogElement>('dlg');
  locked = !!o.locked;
  d.innerHTML = `<div class="grab"></div>${html}${locked ? '' : `<button class="ghost wide" data-a="close">${o.close ?? 'Close'}</button>`}`;
  if (!d.open) d.showModal();
  d.scrollTop = 0;
  ticks.forEach(t => t());
}
export function closeSheet() { const d = $<HTMLDialogElement>('dlg'); locked = false; if (d.open) d.close(); }
export const sheetOpen = () => $<HTMLDialogElement>('dlg').open;

let toastTimer = 0;
export function toast(msg: string) {
  const t = $('toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => t.classList.remove('on'), 2600);
}

actions.tab = v => { S.tab = v as typeof S.tab; if (v === 'today') S.date = today(); render(true); };
actions.close = () => closeSheet();

export function boot() {
  addEventListener('click', e => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-a]');
    if (el && !(el as HTMLButtonElement).disabled) actions[el.dataset.a!]?.(el.dataset.v ?? '', el);
  });
  addEventListener('input', e => { const el = e.target as HTMLElement; if (el.dataset.i) inputs[el.dataset.i]?.((el as HTMLInputElement).value, el); });
  addEventListener('change', e => { const el = e.target as HTMLElement; if (el.dataset.c) inputs[el.dataset.c]?.((el as HTMLInputElement).value, el); });
  addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target as HTMLFormElement;
    forms[f.dataset.form!]?.(Object.fromEntries(new FormData(f)) as Record<string, string>, f);
  });
  $('dlg').addEventListener('cancel', e => { if (locked) e.preventDefault(); });
  setInterval(() => ticks.forEach(t => t()), 500);
  // The Android back button: close a sheet, then return to Today, then leave the app.
  (window as any).__matcoachBack = () => {
    if (sheetOpen()) { if (!locked) closeSheet(); return true; }
    if (S.tab !== 'today') { actions.tab('today', document.body); return true; }
    return false;
  };
}
export const clock = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
