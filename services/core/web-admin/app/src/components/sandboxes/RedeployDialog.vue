<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Message from 'primevue/message';

import BranchSelect from './BranchSelect.vue';
import DataSetChoice from './DataSetChoice.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import Result from '@/common/Result';
import { isSameChoice } from '@/common/data-set-choice';
import { useDataSetsStore } from '@/stores/dataSets';
import { useSandboxesStore } from '@/stores/sandboxes';
import type { ISandbox } from '@/types/sandbox';

interface Props {
  sandbox: ISandbox;
  // With it the user picks a branch and the data; without it the current branch is deployed at its latest commit.
  pickBranch: boolean;
}

const { sandbox, pickBranch } = defineProps<Props>();
const visible = defineModel<boolean>('visible', { required: true });

const sandboxesStore = useSandboxesStore();
const dataSetsStore = useDataSetsStore();
const branch = ref<string | null>(null);
const dataSets = ref<string[]>([]);

const isSwitch = computed(() => pickBranch && branch.value !== null && branch.value !== sandbox.branch);

watch(visible, () => {
  branch.value = null;
  dataSets.value = sandbox.data_sets;
});

async function deploy(): Promise<Result<unknown>> {
  const result = await sandboxesStore.deploy(sandbox.id, {
    branch: isSwitch.value ? (branch.value ?? undefined) : undefined,
    data_sets: isSameChoice(dataSets.value, sandbox.data_sets) ? undefined : dataSets.value,
  });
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
    <template v-if="pickBranch">
      <BranchSelect v-model="branch" :input-id="`switch-${sandbox.id}`" :preselected="sandbox.branch" />
      <DataSetChoice v-model="dataSets" :input-id="`switch-data-${sandbox.id}`" :current="sandbox.data_sets" />
    </template>
    <p v-else>
      The sandbox is deployed again from the latest commit of
      <strong class="font-mono wrap-anywhere">{{ sandbox.branch }}</strong
      >.
    </p>
    <Message severity="warn" icon="pi pi-exclamation-triangle" data-testid="data-warning">
      The sandbox's data will be deleted and it starts
      {{ dataSets.length ? `with ${dataSetsStore.titlesOf(dataSets)}` : 'clean' }}. Its address stays the same, and it
      cannot be opened until the deployment ends.
    </Message>
  </ConfirmDialog>
</template>
