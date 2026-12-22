import { Controller } from '../core/controller';
import { HoldAlt } from '../core/hold-alt';
import { loadSettings, onSettingsChanged, type Settings } from '../utils/settings';

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  async main() {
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
