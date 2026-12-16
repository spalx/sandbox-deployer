<script setup lang="ts">
import { computed, ref } from 'vue';
import Button from 'primevue/button';
import Menu from 'primevue/menu';
import type { MenuItem } from 'primevue/menuitem';

import RedeployDialog from './RedeployDialog.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import { canDestroy, canRedeploy } from '@/common/sandbox';
import { useOpenSandbox } from '@/composables/useOpenSandbox';
import { useSandboxesStore } from '@/stores/sandboxes';
import type { ISandbox } from '@/types/sandbox';

interface Props {
  sandbox: ISandbox;
}

const { sandbox } = defineProps<Props>();

const sandboxesStore = useSandboxesStore();
const { opening, openSandbox } = useOpenSandbox();

const menu = ref<InstanceType<typeof Menu> | null>(null);
const redeployVisible = ref(false);
const pickBranch = ref(false);
const destroyVisible = ref(false);

function askRedeploy(withBranch: boolean) {
  pickBranch.value = withBranch;
  redeployVisible.value = true;
}

const items = computed<MenuItem[]>(() => [
  ...(canRedeploy(sandbox)
    ? [
        { label: 'Switch branch', icon: 'pi pi-arrow-right-arrow-left', command: () => askRedeploy(true) },
        { label: 'Redeploy the latest commit', icon: 'pi pi-refresh', command: () => askRedeploy(false) },
        { separator: true },
      ]
    : []),
  { label: 'Destroy', icon: 'pi pi-trash', command: () => (destroyVisible.value = true) },
]);
</script>

<template>
  <div class="flex items-center gap-1">
    <Button
      v-if="sandbox.status === 'running'"
      outlined
      size="small"
      icon="pi pi-external-link"
      label="Open"
      :aria-label="`Open ${sandbox.branch} in a new tab`"
      :loading="opening"
      :disabled="opening"
      data-testid="open-sandbox"
      @click="openSandbox(sandbox.id)"
    />
    <Button
      v-if="sandbox.status === 'failed' && sandbox.is_owner"
      outlined
      size="small"
      icon="pi pi-refresh"
      label="Retry"
      :aria-label="`Retry ${sandbox.branch}`"
      data-testid="retry-sandbox"
      @click="askRedeploy(false)"
    />
    <slot />
    <template v-if="canDestroy(sandbox)">
      <Button
        text
        size="small"
        icon="pi pi-ellipsis-v"
        :aria-label="`More actions for ${sandbox.branch}`"
        aria-haspopup="true"
        data-testid="more-actions"
        @click="menu?.toggle($event)"
      />
      <Menu ref="menu" :model="items" popup :aria-label="`Actions for ${sandbox.branch}`" />
    </template>

    <RedeployDialog v-model:visible="redeployVisible" :sandbox="sandbox" :pick-branch="pickBranch" />
    <ConfirmDialog
      v-model:visible="destroyVisible"
      header="Destroy this sandbox"
      confirm-label="Destroy sandbox"
      severity="danger"
      :action="() => sandboxesStore.destroy(sandbox.id)"
    >
      <p>
        The sandbox on <strong class="font-mono wrap-anywhere">{{ sandbox.branch }}</strong> is removed with everything
        in it, its data included. This cannot be undone. Its spot becomes free.
      </p>
    </ConfirmDialog>
  </div>
</template>
