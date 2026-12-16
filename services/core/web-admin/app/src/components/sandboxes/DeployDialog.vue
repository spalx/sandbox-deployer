<script setup lang="ts">
import { ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import Button from 'primevue/button';
import Checkbox from 'primevue/checkbox';
import Dialog from 'primevue/dialog';
import Message from 'primevue/message';

import BranchSelect from './BranchSelect.vue';
import DataSetChoice from './DataSetChoice.vue';
import { useCapacityStore } from '@/stores/capacity';
import { useSandboxesStore } from '@/stores/sandboxes';

const visible = defineModel<boolean>('visible', { required: true });

const router = useRouter();
const sandboxesStore = useSandboxesStore();
const capacityStore = useCapacityStore();

const branch = ref<string | null>(null);
const dataSets = ref<string[]>([]);
const isPublic = ref(false);
const sending = ref(false);
const error = ref('');

watch(visible, () => {
  branch.value = null;
  dataSets.value = [];
  isPublic.value = false;
  error.value = '';
});

async function deploy() {
  if (!branch.value || sending.value) return;

  sending.value = true;
  error.value = '';
  const result = await sandboxesStore.create({
    branch: branch.value,
    is_public: isPublic.value,
    data_sets: dataSets.value.length ? dataSets.value : undefined,
  });
  sending.value = false;

  if (result.success) {
    visible.value = false;
    await router.push({ name: 'sandbox', params: { id: result.data.id } });
    return;
  }
  if (result.status === 409) {
    error.value = 'The last free spot was just taken. Nothing was deployed. Try again when a sandbox is destroyed.';
    await capacityStore.fetch();
    return;
  }
  error.value = result.message;
}
</script>

<template>
  <Dialog v-model:visible="visible" modal :draggable="false" header="Deploy a sandbox" data-testid="deploy-dialog">
    <form class="space-y-5" @submit.prevent="deploy">
      <BranchSelect v-model="branch" input-id="deploy-branch" />
      <DataSetChoice v-model="dataSets" input-id="deploy-data-set" />

      <div class="flex gap-3">
        <Checkbox
          v-model="isPublic"
          binary
          input-id="deploy-public"
          aria-describedby="deploy-public-hint"
          class="mt-0.5"
          data-testid="deploy-public"
        />
        <div>
          <label for="deploy-public" class="cursor-pointer font-medium">Visible to other users</label>
          <p id="deploy-public-hint" class="text-sm text-ink-soft">
            They can open it and read its log and notes. You can change this later.
          </p>
        </div>
      </div>

      <Message v-if="error" severity="error" icon="pi pi-exclamation-circle" data-testid="dialog-error">
        {{ error }}
      </Message>

      <div class="flex flex-wrap justify-end gap-2">
        <Button type="button" outlined label="Cancel" @click="visible = false" />
        <Button
          type="submit"
          label="Deploy sandbox"
          :loading="sending"
          :disabled="sending || !branch || capacityStore.isFull"
          data-testid="deploy-submit"
        />
      </div>
    </form>
  </Dialog>
</template>
