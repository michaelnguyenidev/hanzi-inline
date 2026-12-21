import { METHOD_OPTIONS, loadSettings, saveSettings } from '../../utils/settings';

const TOGGLES = ['showPinyin', 'showZhuyin', 'showHanViet'] as const;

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
}

void init();
