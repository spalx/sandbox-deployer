import { ref } from 'vue';

import { useNotify } from '@/composables/useNotify';
import { isHttpUrl } from '@/common/url';
import sandboxesService from '@/services/Sandboxes';

export function useOpenSandbox() {
  const opening = ref(false);
  const { notifyError } = useNotify();

  async function openSandbox(id: string): Promise<void> {
    // Opened before the request: pop-up blockers allow a tab only during the click itself.
    const tab = window.open('about:blank', '_blank');
    if (!tab) {
      notifyError('The sandbox was not opened', 'Allow pop-ups for this site in your browser and try again.');
      return;
    }
    // The sandbox runs unreviewed code, which must not reach this page through its opener.
    tab.opener = null;
    tab.document.title = 'Opening sandbox';

    opening.value = true;
    const result = await sandboxesService.createTicket(id);
    opening.value = false;

    if (result.success && isHttpUrl(result.data.url)) {
      tab.location.replace(result.data.url);
      return;
    }
    tab.close();
    notifyError('The sandbox was not opened', result.message || 'The server gave an address that cannot be opened.');
  }

  return { opening, openSandbox };
}
