<script setup lang="ts">
import { ref, watch } from 'vue';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import Message from 'primevue/message';

import type Result from '@/common/Result';

interface Props {
  header: string;
  confirmLabel: string;
  severity?: 'danger';
  ready?: boolean;
  action: () => Promise<Result<unknown>>;
}

const { header, confirmLabel, severity = undefined, ready = true, action } = defineProps<Props>();
const visible = defineModel<boolean>('visible', { required: true });

const working = ref(false);
const error = ref('');

watch(visible, () => (error.value = ''));

async function confirm() {
  working.value = true;
  error.value = '';
  const result = await action();
  working.value = false;
  if (result.success) visible.value = false;
  else error.value = result.message;
}
</script>

<template>
  <Dialog v-model:visible="visible" modal :draggable="false" :header="header" data-testid="confirm-dialog">
    <div class="space-y-4">
      <slot />
      <Message v-if="error" severity="error" icon="pi pi-exclamation-circle" data-testid="dialog-error">
        {{ error }}
      </Message>
      <div class="flex flex-wrap justify-end gap-2 pt-1">
        <Button outlined label="Cancel" autofocus data-testid="cancel" @click="visible = false" />
        <Button
          :label="confirmLabel"
          :severity="severity"
          :loading="working"
          :disabled="working || !ready"
          data-testid="confirm"
          @click="confirm"
        />
      </div>
    </div>
  </Dialog>
</template>
