import { HOLD_SCOPE_OPTIONS, METHOD_OPTIONS, loadSettings, saveSettings, type HoldScope } from '../../utils/settings';

const TOGGLES = ['showPinyin', 'showZhuyin', 'showHanViet', 'holdAlt'] as const;

async function init() {
  const settings = await loadSettings();
  const methodsBox = document.querySelector<HTMLFieldSetElement>('#methods')!;

  for (const option of METHOD_OPTIONS) {
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'method';
    input.value = option.id;
    input.checked = settings.method === option.id;
    input.addEventListener('change', () => void saveSettings({ method: option.id }));

    const label = document.createElement('label');
    label.append(input, ` ${option.label}`);
    methodsBox.append(label);
  }

  for (const key of TOGGLES) {
    const input = document.querySelector<HTMLInputElement>(`input[name="${key}"]`)!;
    input.checked = settings[key];
    input.addEventListener('change', () => void saveSettings({ [key]: input.checked }));
  }

  const scope = document.querySelector<HTMLSelectElement>('select[name="holdScope"]')!;
  scope.append(...HOLD_SCOPE_OPTIONS.map((o) => new Option(o.label, o.id)));
  scope.value = settings.holdScope;
  scope.addEventListener('change', () => void saveSettings({ holdScope: scope.value as HoldScope }));
}

void init();
