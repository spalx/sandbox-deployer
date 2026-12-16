<script setup lang="ts">
import { computed, onMounted } from 'vue';
import Button from 'primevue/button';
import Message from 'primevue/message';
import Select from 'primevue/select';

import { useDataSetsStore } from '@/stores/dataSets';

interface IOption {
  name: string | null;
  title: string;
  description?: string;
}

interface Props {
  inputId: string;
  // Shows the choice without any data set too, for a sandbox whose own was removed and can only start empty.
  isAlwaysShown?: boolean;
}

const EMPTY: IOption = { name: null, title: 'Empty' };

const { inputId, isAlwaysShown = false } = defineProps<Props>();
const dataSet = defineModel<string | null>({ required: true });

const dataSetsStore = useDataSetsStore();

const options = computed<IOption[]>(() => [EMPTY, ...dataSetsStore.dataSets]);
const isShown = computed(() => isAlwaysShown || dataSetsStore.dataSets.length > 0);
// The option itself, as Select shows its placeholder for a value of null.
const chosen = computed({
  get: () => options.value.find(({ name }) => name === dataSet.value) ?? null,
  set: (option) => (dataSet.value = option?.name ?? null),
});

onMounted(() => dataSetsStore.fetch());
</script>

<template>
  <div v-if="isShown || dataSetsStore.error">
    <template v-if="isShown">
      <label :id="`${inputId}-label`" :for="inputId" class="mb-1.5 block font-medium">Starting data</label>
      <Select
        v-model="chosen"
        :label-id="inputId"
        :aria-labelledby="`${inputId}-label`"
        :options="options"
        option-label="title"
        scroll-height="16rem"
        placeholder="Pick the starting data"
        data-testid="data-set-select"
      >
        <template #option="{ option }">
          <span class="min-w-0 flex-1 wrap-anywhere" data-testid="data-set-option">{{ option.title }}</span>
        </template>
      </Select>
      <p
        v-if="chosen?.description"
        class="mt-1.5 text-sm wrap-anywhere text-ink-soft"
        data-testid="data-set-description"
      >
        {{ chosen.description }}
      </p>
    </template>
    <Message
      v-if="dataSetsStore.error"
      severity="warn"
      icon="pi pi-exclamation-triangle"
      :class="{ 'mt-2': isShown }"
      data-testid="data-sets-error"
    >
      The data sets were not loaded. {{ dataSetsStore.error }}
      <Button text size="small" label="Load again" class="-ml-3" @click="dataSetsStore.fetch()" />
    </Message>
  </div>
</template>
