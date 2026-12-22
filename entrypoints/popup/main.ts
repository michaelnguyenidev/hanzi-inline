import {
  HOLD_SCOPE_OPTIONS,
  METHOD_OPTIONS,
  ZHUYIN_FONT_OPTIONS,
  ZHUYIN_POSITION_OPTIONS,
  loadSettings,
  saveSettings,
  type HoldScope,
  type MethodId,
} from '../../utils/settings';

const TOGGLES = ['showPinyin', 'showZhuyin', 'showHanViet', 'holdAlt'] as const;

// One radio button per option, added to `box`.
function addRadios<T extends string>(
  box: HTMLElement,
  name: string,
  options: readonly { id: T; label: string }[],
  current: T,
  onPick: (id: T) => void,
) {
  for (const option of options) {
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = name;
    input.value = option.id;
    input.checked = current === option.id;
    input.addEventListener('change', () => onPick(option.id));

    const label = document.createElement('label');
    label.append(input, ` ${option.label}`);
    box.append(label);
  }
}

async function init() {
  const settings = await loadSettings();
  const box = (id: string) => document.querySelector<HTMLFieldSetElement>(`#${id}`)!;
  const zhuyinBoxes = [box('zhuyin-position'), box('zhuyin-font')];
  // The two groups change B2 only, so they show only while B2 is chosen.
  const showZhuyinBoxes = (method: MethodId) => zhuyinBoxes.forEach((b) => (b.hidden = method !== 'ruby-zhuyin'));

  addRadios(zhuyinBoxes[0]!, 'zhuyinPosition', ZHUYIN_POSITION_OPTIONS, settings.zhuyinPosition, (id) => void saveSettings({ zhuyinPosition: id }));
  addRadios(zhuyinBoxes[1]!, 'zhuyinFont', ZHUYIN_FONT_OPTIONS, settings.zhuyinFont, (id) => void saveSettings({ zhuyinFont: id }));
  showZhuyinBoxes(settings.method);

  addRadios(box('methods'), 'method', METHOD_OPTIONS, settings.method, (id) => {
    showZhuyinBoxes(id);
    void saveSettings({ method: id });
  });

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
