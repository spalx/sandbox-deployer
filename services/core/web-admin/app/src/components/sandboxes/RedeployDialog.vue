<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Message from 'primevue/message';

import BranchSelect from './BranchSelect.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import Result from '@/common/Result';
import { useSandboxesStore } from '@/stores/sandboxes';
import type { ISandbox } from '@/types/sandbox';

interface Props {
  sandbox: ISandbox;
  // With it the user picks a branch; without it the current branch is deployed at its latest commit.
  pickBranch: boolean;
}

const { sandbox, pickBranch } = defineProps<Props>();
const visible = defineModel<boolean>('visible', { required: true });

const sandboxesStore = useSandboxesStore();
const branch = ref<string | null>(null);

const isSwitch = computed(() => pickBranch && branch.value !== null && branch.value !== sandbox.branch);

watch(visible, () => (branch.value = null));

async function deploy(): Promise<Result<unknown>> {
  const result = await sandboxesStore.deploy(sandbox.id, isSwitch.value ? (branch.value ?? undefined) : undefined);
  if (result.status !== 409) return result;

  await sandboxesStore.fetchOne(sandbox.id);
  return new Result(false, undefined, [
    'This sandbox is already being changed. Wait until it is done, then try again.',
  ]);
}
</script>

<template>
  <ConfirmDialog
    v-model:visible="visible"
    :header="pickBranch ? 'Switch branch' : 'Redeploy the latest commit'"
    :confirm-label="isSwitch ? 'Delete data and switch' : 'Delete data and redeploy'"
    :ready="!pickBranch || branch !== null"
    :action="deploy"
  >
    <BranchSelect v-if="pickBranch" v-model="branch" :input-id="`switch-${sandbox.id}`" :preselected="sandbox.branch" />
    <p v-else>
      The sandbox is deployed again from the latest commit of
      <strong class="font-mono wrap-anywhere">{{ sandbox.branch }}</strong
      >.
    </p>
    <Message severity="warn" icon="pi pi-exclamation-triangle" data-testid="data-warning">
      The sandbox's data will be deleted and it starts clean. Its address stays the same, and it cannot be opened until
      the deployment ends.
    </Message>
  </ConfirmDialog>
</template>
