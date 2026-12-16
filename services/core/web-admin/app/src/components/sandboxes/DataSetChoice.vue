<script setup lang="ts">
import { computed, onMounted } from 'vue';
import Button from 'primevue/button';
import Checkbox from 'primevue/checkbox';
import Message from 'primevue/message';

import { withDataSet, withoutDataSet } from '@/common/data-set-choice';
import { useDataSetsStore } from '@/stores/dataSets';

interface IOption {
  name: string;
  title: string;
  description: string;
  needs?: string;
}

interface Props {
  inputId: string;
  // What the sandbox started on, shown even when it was removed from the server, so it can be unticked.
  current?: string[];
}

const { inputId, current = [] } = defineProps<Props>();
const chosen = defineModel<string[]>({ required: true });

const dataSetsStore = useDataSetsStore();

const removed = computed<IOption[]>(() =>
  dataSetsStore.isLoaded
    ? current
        .filter((name) => !dataSetsStore.dataSets.some((dataSet) => dataSet.name === name))
        .map((name) => ({ name, title: name, description: 'No longer on the server. Untick it to deploy.' }))
    : []
);
const options = computed<IOption[]>(() => [
  ...dataSetsStore.dataSets.map(({ name, title, description, requires }) => ({
    name,
    title,
    description,
    needs: dataSetsStore.titlesOf(requires),
  })),
  ...removed.value,
]);

function toggle(name: string, isTicked: boolean) {
  const change = isTicked ? withDataSet : withoutDataSet;
  chosen.value = change(chosen.value, name, dataSetsStore.dataSets);
}

onMounted(() => dataSetsStore.fetch());
</script>

<template>
  <div v-if="options.length || dataSetsStore.error">
    <fieldset v-if="options.length" data-testid="data-sets">
      <legend class="font-medium">Starting data</legend>
      <p class="text-sm text-ink-soft" data-testid="data-sets-hint">
        {{ chosen.length ? 'Each part you tick is loaded.' : 'Nothing is ticked, so the sandbox starts empty.' }}
      </p>
      <ul class="mt-2.5 space-y-2.5">
        <li v-for="option in options" :key="option.name" class="flex gap-3" data-testid="data-set">
          <Checkbox
            binary
            :model-value="chosen.includes(option.name)"
            :input-id="`${inputId}-${option.name}`"
            :aria-describedby="`${inputId}-${option.name}-hint`"
            class="mt-0.5"
            @update:model-value="toggle(option.name, $event)"
          />
          <div class="min-w-0">
            <label :for="`${inputId}-${option.name}`" class="cursor-pointer wrap-anywhere">{{ option.title }}</label>
            <p :id="`${inputId}-${option.name}-hint`" class="text-sm wrap-anywhere text-ink-soft">
              {{ option.description }}
              <span v-if="option.needs" class="block" data-testid="data-set-needs">Needs {{ option.needs }}</span>
            </p>
          </div>
        </li>
      </ul>
    </fieldset>
    <Message
      v-if="dataSetsStore.error"
      severity="warn"
      icon="pi pi-exclamation-triangle"
      :class="{ 'mt-2': options.length }"
      data-testid="data-sets-error"
    >
      The data sets were not loaded. {{ dataSetsStore.error }}
      <Button text size="small" label="Load again" class="-ml-3" @click="dataSetsStore.fetch()" />
    </Message>
  </div>
</template>
