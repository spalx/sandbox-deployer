<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import Button from 'primevue/button';
import Message from 'primevue/message';
import Select from 'primevue/select';

import sandboxesService from '@/services/Sandboxes';
import type { IBranches } from '@/types/sandbox';

interface Props {
  inputId: string;
  // Offered first, and chosen until the user picks another. The default branch when there is none.
  preselected?: string;
}

const { inputId, preselected = undefined } = defineProps<Props>();
const branch = defineModel<string | null>({ required: true });

const loading = ref(false);
const error = ref('');
const loaded = ref<IBranches | null>(null);

const options = computed(() => {
  const first = [preselected, loaded.value?.default_branch];
  const rank = (name: string) => (first.includes(name) ? first.indexOf(name) : first.length);
  return [...(loaded.value?.branches ?? [])].sort(
    (a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name)
  );
});

async function load() {
  loading.value = true;
  const result = await sandboxesService.getBranches();
  loading.value = false;
  error.value = result.message;
  if (!result.success) return;

  loaded.value = result.data;
  const isOffered = result.data.branches.some(({ name }) => name === preselected);
  branch.value = isOffered && preselected ? preselected : result.data.default_branch;
}

onMounted(load);
</script>

<template>
  <div>
    <label :id="`${inputId}-label`" :for="inputId" class="mb-1.5 block font-medium">Branch</label>
    <Select
      v-model="branch"
      :label-id="inputId"
      :aria-labelledby="`${inputId}-label`"
      :options="options"
      option-label="name"
      option-value="name"
      filter
      auto-filter-focus
      filter-placeholder="Search branches"
      empty-filter-message="No branch has that in its name."
      scroll-height="16rem"
      :loading="loading"
      :disabled="loading || !loaded"
      :placeholder="loading ? 'Loading branches' : 'Pick a branch'"
      label-class="font-mono"
      data-testid="branch-select"
    >
      <template #option="{ option }">
        <span class="min-w-0 flex-1 font-mono wrap-anywhere" data-testid="branch-option">{{ option.name }}</span>
        <span v-if="option.name === loaded?.default_branch" class="shrink-0 text-sm font-normal text-ink-soft">
          default
        </span>
      </template>
    </Select>
    <Message v-if="error" severity="error" icon="pi pi-exclamation-circle" class="mt-2" data-testid="branches-error">
      The branches were not loaded. {{ error }}
      <Button text size="small" label="Load again" class="-ml-3" @click="load" />
    </Message>
  </div>
</template>
