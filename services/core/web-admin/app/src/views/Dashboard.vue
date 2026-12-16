<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import Button from 'primevue/button';
import Message from 'primevue/message';
import Skeleton from 'primevue/skeleton';

import CapacityPanel from '@/components/capacity/CapacityPanel.vue';
import DeployDialog from '@/components/sandboxes/DeployDialog.vue';
import SandboxRow from '@/components/sandboxes/SandboxRow.vue';
import { useCapacityStore } from '@/stores/capacity';
import { useDataSetsStore } from '@/stores/dataSets';
import { useSandboxesStore } from '@/stores/sandboxes';

const sandboxesStore = useSandboxesStore();
const capacityStore = useCapacityStore();
const dataSetsStore = useDataSetsStore();

const deployVisible = ref(false);

const sections = computed(() => [
  {
    id: 'own',
    title: 'Your sandboxes',
    sandboxes: sandboxesStore.own,
    empty: 'You have no sandbox yet. Deploy one to get a full running copy of a branch, at an address of its own.',
  },
  {
    id: 'shared',
    title: 'Shared by others',
    sandboxes: sandboxesStore.shared,
    empty: 'Nobody shares a sandbox at the moment.',
  },
]);

onMounted(() => {
  void sandboxesStore.fetch();
  void capacityStore.fetch();
  void dataSetsStore.fetch();
});
</script>

<template>
  <h1 class="sr-only">Dashboard</h1>
  <CapacityPanel @deploy="deployVisible = true" />

  <Message
    v-if="sandboxesStore.error"
    severity="error"
    icon="pi pi-exclamation-circle"
    class="mt-8"
    data-testid="sandboxes-error"
  >
    The sandboxes were not loaded. {{ sandboxesStore.error }}
    <Button text size="small" label="Load again" class="-ml-3" @click="sandboxesStore.fetch()" />
  </Message>

  <div v-if="!sandboxesStore.loaded && !sandboxesStore.error" class="mt-8" data-testid="sandboxes-loading">
    <span class="sr-only" role="status">Loading sandboxes</span>
    <Skeleton class="mb-3 h-6 w-40" />
    <Skeleton class="h-40 w-full" />
  </div>

  <template v-if="sandboxesStore.loaded">
    <section
      v-for="section in sections"
      :key="section.id"
      :aria-labelledby="`${section.id}-title`"
      class="mt-8"
      :data-testid="`${section.id}-sandboxes`"
    >
      <h2 :id="`${section.id}-title`" class="mb-3">{{ section.title }}</h2>
      <ul v-if="section.sandboxes.length" class="divide-y divide-line rounded-lg border border-line bg-panel">
        <SandboxRow v-for="sandbox in section.sandboxes" :key="sandbox.id" :sandbox="sandbox" />
      </ul>
      <p v-else class="max-w-prose text-ink-soft" :data-testid="`${section.id}-empty`">{{ section.empty }}</p>
    </section>
  </template>

  <DeployDialog v-model:visible="deployVisible" />
</template>
