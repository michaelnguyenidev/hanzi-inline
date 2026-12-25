import { browser } from 'wxt/browser';
import { Controller } from '../core/controller';
import { HoldAlt } from '../core/hold-key';
import { createTextSize } from '../core/text-size';
import { loadSettings, onSettingsChanged, type Settings } from '../utils/settings';
import { HOSTNAME_MESSAGE, loadTextSize, onTextSizeChanged } from '../utils/text-size';

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  async main() {
    // "Cỡ chữ" stands beside the methods: its own value for this hostname, no part of Settings or the Controller.
    const textSize = createTextSize();
    browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if ((message as { type?: unknown } | null)?.type === HOSTNAME_MESSAGE) sendResponse(location.hostname);
    });
    onTextSizeChanged(location.hostname, (percent) => textSize.set(percent));
    void loadTextSize(location.hostname).then((percent) => textSize.set(percent));

    const controller = new Controller();
    const holdAlt = new HoldAlt({
      onHold: (pointer) => void controller.press(pointer),
      onRelease: () => void controller.release(),
    });
    const apply = (settings: Settings) => {
      const applied = controller.apply(settings);
      // The key and mouse listeners exist only while the mode is on.
      if (settings.holdAlt && settings.method !== 'off') holdAlt.start();
      else holdAlt.stop();
      return applied;
    };
    // Subscribe before the first load so a change made during startup is not missed;
    // the controller queue keeps the order, and the last request wins.
    onSettingsChanged((settings) => void apply(settings));
    await apply(await loadSettings());
  },
});
