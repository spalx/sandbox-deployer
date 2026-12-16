<script setup lang="ts">
import { ref, watch } from 'vue';
import ToggleSwitch from 'primevue/toggleswitch';

import { useNotify } from '@/composables/useNotify';
import { useSandboxesStore } from '@/stores/sandboxes';
import type { ISandbox } from '@/types/sandbox';

interface Props {
  sandbox: ISandbox;
}

const { sandbox } = defineProps<Props>();

const sandboxesStore = useSandboxesStore();
const { notifyError } = useNotify();
const saving = ref(false);
const checked = ref(sandbox.is_public);

watch(
  () => sandbox.is_public,
  (isPublic) => (checked.value = isPublic)
);

async function save(isPublic: boolean) {
  saving.value = true;
  const result = await sandboxesStore.setPublic(sandbox.id, isPublic);
  saving.value = false;
  if (result.success) return;

  checked.value = sandbox.is_public;
  notifyError('The visibility was not changed', result.message);
}
</script>

<template>
  <label class="inline-flex cursor-pointer items-center gap-2.5 whitespace-nowrap">
    <ToggleSwitch
      v-model="checked"
      :disabled="saving || sandbox.status === 'destroying'"
      data-testid="visibility"
      @update:model-value="save"
    />
    Visible to others
  </label>
</template>
