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
  type SettingsPatch,
} from '../../utils/settings';
import { initZoom } from './zoom';

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

function addInput(box: HTMLElement, type: 'radio' | 'checkbox', name: string, value: string, text: string): HTMLInputElement {
  const input = document.createElement('input');
  Object.assign(input, { type, name, value });
  const label = document.createElement('label');
  label.append(input, ` ${text}`);
  box.append(label);
  return input;
}

// One radio button per option, added to `box`.
function addRadios<T extends string>(
  box: HTMLElement,
  name: string,
  options: readonly { id: T; label: string }[],
  current: T,
  onPick: (id: T) => void,
) {
  for (const option of options) {
    const input = addInput(box, 'radio', name, option.id, option.label);
    input.checked = current === option.id;
    input.addEventListener('change', () => onPick(option.id));
  }
}

const GROUP_LABELS = { zhuyin: 'Zhuyin', pinyin: 'Pinyin' };

// The options of a <select>, under a heading for each group. Grouped options come one group after the other in the list.
function fillSelect<T extends string>(name: string, options: readonly Choice<T>[], current: T, onPick: (id: T) => void) {
  const select = find<HTMLSelectElement>(`select[name="${name}"]`);
  for (const { id, label, kind, group } of options) {
    let box: HTMLElement = select;
    if (group) {
      box = select.querySelector<HTMLElement>(`optgroup[label="${GROUP_LABELS[group]}"]`) ?? select.appendChild(document.createElement('optgroup'));
      (box as HTMLOptGroupElement).label = GROUP_LABELS[group];
    }
    box.append(new Option(kind ? `${label} – ${kind}` : label, id));
  }
  select.value = current;
  select.addEventListener('change', () => onPick(select.value as T));
}

async function init() {
  let settings = await loadSettings();
  const rowInputs = TOOLTIP_ROW_OPTIONS.map(({ id, label }) => {
    const input = addInput(find('#tooltip-rows'), 'checkbox', 'tooltipRow', id, label);
    input.checked = settings.tooltip[id];
    input.addEventListener('change', () => change({ tooltip: { [id]: input.checked } }));
    return { id, input };
  });

  // What is on the popup besides the inputs themselves: only what fits the chosen method and options.
  function refresh() {
    const { method, ruby, tooltip, holdAlt } = settings;
    document.querySelectorAll<HTMLElement>('[data-method]').forEach((box) => (box.hidden = box.dataset.method !== method));
    find('#ruby-status').textContent = rubyShowsSomething(ruby) ? '' : 'Chưa chọn gì để hiện: hãy chọn phiên âm, Hán Việt hoặc một font.';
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

  addRadios(find('#methods'), 'method', METHOD_OPTIONS, settings.method, (method) => change({ method }));
  addRadios(find('#ruby-reading'), 'rubyReading', RUBY_READING_OPTIONS, settings.ruby.reading, (reading) => change({ ruby: { reading } }));
  fillSelect('rubyFont', RUBY_FONT_OPTIONS, settings.ruby.font, (font) => change({ ruby: { font } }));
  fillSelect('fontFamily', FONT_FAMILY_OPTIONS, settings.fontMethod.family, (family) => change({ fontMethod: { family } }));

  const hanViet = find<HTMLInputElement>('input[name="rubyHanViet"]');
  hanViet.checked = settings.ruby.hanViet;
  hanViet.addEventListener('change', () => change({ ruby: { hanViet: hanViet.checked } }));

  const holdAlt = find<HTMLInputElement>('input[name="holdAlt"]');
  holdAlt.checked = settings.holdAlt;
  holdAlt.addEventListener('change', () => change({ holdAlt: holdAlt.checked }));

  fillSelect('holdScope', HOLD_SCOPE_OPTIONS, settings.holdScope, (holdScope) => change({ holdScope }));

  refresh();
}

void init();
// On its own: the page's zoom is not a setting and does not wait for them.
void initZoom(find('select[name="pageZoom"]'), find('#zoom-status'));
