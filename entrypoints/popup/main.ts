import { browser } from 'wxt/browser';
import type { FontFamilyId } from '../../fonts/registry';
import {
  FONT_FAMILY_OPTIONS,
  HOLD_SCOPE_OPTIONS,
  METHOD_OPTIONS,
  RUBY_FONT_OPTIONS,
  RUBY_READING_OPTIONS,
  TOOLTIP_ROW_OPTIONS,
  loadSettings,
  mergeSettings,
  rubyShowsSomething,
  saveSettings,
  type Choice,
  type RubyFont,
  type SettingsPatch,
} from '../../utils/settings';
import { LANGUAGE_CHOICES, languageFor, loadLanguage, saveLanguage, type LanguageChoice } from './language';
import { LANGUAGE_NAMES, TEXT, type PopupText } from './text';
import { initTextSize } from './text-size';

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const all = (selector: string) => document.querySelectorAll<HTMLElement>(selector);

/** The keys of the table that are one string: what `data-text` and `data-label` of index.html may name. */
type StringKey = { [K in keyof PopupText]: PopupText[K] extends string ? K : never }[keyof PopupText];

let text: PopupText;

// Everything that depends on the language: each is written once now, and again at every change of language.
const writers: (() => void)[] = [];
function bind(write: () => void) {
  writers.push(write);
  write();
}

function useLanguage(choice: LanguageChoice) {
  const lang = languageFor(choice, browser.i18n.getUILanguage());
  text = TEXT[lang];
  document.documentElement.lang = lang;
  document.title = text.name;
  for (const write of writers) write();
}

function addInput(box: HTMLElement, type: 'radio' | 'checkbox', name: string, value: string, words: () => string): HTMLInputElement {
  const input = document.createElement('input');
  Object.assign(input, { type, name, value });
  const label = document.createElement('label');
  const node = document.createTextNode('');
  label.append(input, node);
  box.append(label);
  bind(() => (node.data = ` ${words()}`));
  return input;
}

// One radio button per option, added to `box`.
function addRadios<T extends string>(
  box: HTMLElement,
  name: string,
  options: readonly { id: T }[],
  words: (id: T) => string,
  current: T,
  onPick: (id: T) => void,
) {
  for (const { id } of options) {
    const input = addInput(box, 'radio', name, id, () => words(id));
    input.checked = current === id;
    input.addEventListener('change', () => onPick(id));
  }
}

const GROUP_LABELS = { zhuyin: 'Zhuyin', pinyin: 'Pinyin' };

// The options of a <select>, under a heading for each group. Grouped options come one group after the other in the list.
function fillSelect<T extends string>(
  name: string,
  options: readonly Choice<T>[],
  words: (option: Choice<T>) => string,
  current: T,
  onPick: (id: T) => void,
) {
  const select = find<HTMLSelectElement>(`select[name="${name}"]`);
  for (const option of options) {
    let box: HTMLElement = select;
    const { id, group } = option;
    if (group) {
      box = select.querySelector<HTMLElement>(`optgroup[label="${GROUP_LABELS[group]}"]`) ?? select.appendChild(document.createElement('optgroup'));
      (box as HTMLOptGroupElement).label = GROUP_LABELS[group];
    }
    const element = new Option('', id);
    box.append(element);
    bind(() => (element.textContent = words(option)));
  }
  select.value = current;
  select.addEventListener('change', () => onPick(select.value as T));
}

const fontWords = ({ id, label }: Choice<RubyFont | FontFamilyId>) => (id === 'page' ? text.pageFont : `${label} – ${text.fontKind[id]}`);

async function init() {
  const [loaded, language] = await Promise.all([loadSettings(), loadLanguage()]);
  let settings = loaded;
  useLanguage(language);
  for (const element of all('[data-text]')) bind(() => (element.textContent = text[element.dataset.text as StringKey]));
  for (const element of all('[data-label]')) bind(() => element.setAttribute('aria-label', text[element.dataset.label as StringKey]));

  const rowInputs = TOOLTIP_ROW_OPTIONS.map(({ id }) => {
    const input = addInput(find('#tooltip-rows'), 'checkbox', 'tooltipRow', id, () => text.tooltipRow[id]);
    input.checked = settings.tooltip[id];
    input.addEventListener('change', () => change({ tooltip: { [id]: input.checked } }));
    return { id, input };
  });

  // What is on the popup besides the inputs themselves: only what fits the chosen method and options.
  function refresh() {
    const { method, ruby, tooltip, holdAlt } = settings;
    all('[data-method]').forEach((box) => (box.hidden = box.dataset.method !== method));
    find('#ruby-status').textContent = rubyShowsSomething(ruby) ? '' : text.rubyNothing;
    // The last ticked row cannot be unticked: a box with no row would show nothing.
    const ticked = rowInputs.filter(({ id }) => tooltip[id]);
    for (const { id, input } of rowInputs) input.disabled = ticked.length === 1 && tooltip[id];
    find('#hold-scope').hidden = !holdAlt || method === 'tooltip'; // Tooltip always means the word under the pointer
  }

  function change(patch: SettingsPatch) {
    settings = mergeSettings(settings, patch);
    refresh();
    void saveSettings(patch);
  }

  addRadios(find('#methods'), 'method', METHOD_OPTIONS, (id) => text.method[id], settings.method, (method) => change({ method }));
  addRadios(find('#ruby-reading'), 'rubyReading', RUBY_READING_OPTIONS, (id) => text.rubyReading[id], settings.ruby.reading, (reading) => change({ ruby: { reading } }));
  fillSelect('rubyFont', RUBY_FONT_OPTIONS, fontWords, settings.ruby.font, (font) => change({ ruby: { font } }));
  fillSelect('fontFamily', FONT_FAMILY_OPTIONS, fontWords, settings.fontMethod.family, (family) => change({ fontMethod: { family } }));

  const hanViet = find<HTMLInputElement>('input[name="rubyHanViet"]');
  hanViet.checked = settings.ruby.hanViet;
  hanViet.addEventListener('change', () => change({ ruby: { hanViet: hanViet.checked } }));

  const holdAlt = find<HTMLInputElement>('input[name="holdAlt"]');
  holdAlt.checked = settings.holdAlt;
  holdAlt.addEventListener('change', () => change({ holdAlt: holdAlt.checked }));

  fillSelect('holdScope', HOLD_SCOPE_OPTIONS, ({ id }) => text.holdScope[id], settings.holdScope, (holdScope) => change({ holdScope }));

  // Not a setting: it changes the popup's words and nothing on any page.
  fillSelect('language', LANGUAGE_CHOICES, ({ id }) => (id === 'auto' ? text.followChrome : LANGUAGE_NAMES[id]), language, (choice) => {
    useLanguage(choice);
    void saveLanguage(choice);
  });

  // On its own: the text size is not a setting of the extension.
  bind(initTextSize(find('select[name="textSize"]'), find('#text-size-status'), () => text.textSizeRefused));
  bind(refresh);
  document.body.hidden = false;
}

void init();
