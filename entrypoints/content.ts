import { Controller } from '../core/controller';
import { loadSettings, onSettingsChanged } from '../utils/settings';

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  async main() {
    const controller = new Controller();
    // Subscribe before the first load so a change made during startup is not missed;
    // the controller queue keeps the order, and the last request wins.
    onSettingsChanged((settings) => controller.apply(settings));
    await controller.apply(await loadSettings());
  },
});
