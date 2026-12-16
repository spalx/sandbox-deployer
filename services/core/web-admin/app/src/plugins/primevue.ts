import type { App } from 'vue';
import PrimeVue from 'primevue/config';
import ToastService from 'primevue/toastservice';

import preset from '@/presets/console';

export default {
  install(app: App): void {
    app.use(PrimeVue, { unstyled: true, pt: preset, ptOptions: { mergeSections: true, mergeProps: true } });
    app.use(ToastService);
  },
};
