<script setup lang="ts">
import { computed } from 'vue';
import Button from 'primevue/button';
import Message from 'primevue/message';
import Skeleton from 'primevue/skeleton';

import SpotsMeter from './SpotsMeter.vue';
import { fullReason, limitText, splitSpots } from '@/common/capacity';
import { useCapacityStore } from '@/stores/capacity';
import { useSandboxesStore } from '@/stores/sandboxes';

defineEmits<{ deploy: [] }>();

const capacityStore = useCapacityStore();
const sandboxesStore = useSandboxesStore();

const capacity = computed(() => capacityStore.capacity);
const ownCount = computed(() => sandboxesStore.own.length);
const reason = computed(() => (capacity.value ? fullReason(capacity.value, ownCount.value) : ''));
</script>

<template>
  <section aria-labelledby="capacity-title" class="rounded-lg border border-line bg-panel p-5 sm:p-6">
    <h2 id="capacity-title" class="sr-only">Spots</h2>

    <Message
      v-if="!capacity && capacityStore.error"
      severity="error"
      icon="pi pi-exclamation-circle"
      data-testid="capacity-error"
    >
      The number of free spots was not loaded. {{ capacityStore.error }}
      <Button text size="small" label="Load again" class="-ml-3" @click="capacityStore.fetch()" />
    </Message>

    <div v-else class="grid items-center gap-x-10 gap-y-5 md:grid-cols-[auto_minmax(0,1fr)_auto]">
      <template v-if="capacity">
        <p data-testid="spots-summary">
          <span class="block text-4xl leading-none font-semibold [word-spacing:0.08em]" data-testid="spots-free-count"
            >{{ Math.max(0, capacity.free) }} free</span
          >
          <span class="mt-1.5 block text-ink-soft">{{ capacity.used }} of {{ capacity.total }} spots used</span>
        </p>
        <SpotsMeter :spots="splitSpots(capacity, ownCount)" />
      </template>
      <template v-else>
        <Skeleton class="h-14 w-32" />
        <Skeleton class="h-9 w-full" />
      </template>

      <Button
        icon="pi pi-plus"
        label="Deploy sandbox"
        :disabled="!capacity || capacityStore.isFull"
        :aria-describedby="reason ? 'deploy-reason' : undefined"
        data-testid="deploy-sandbox"
        @click="$emit('deploy')"
      />

      <div v-if="capacity && (reason || limitText(capacity))" class="space-y-1 text-sm md:col-span-3">
        <p v-if="reason" id="deploy-reason" class="font-medium" data-testid="deploy-reason">{{ reason }}</p>
        <p v-if="limitText(capacity)" class="text-ink-soft" data-testid="limited-by">{{ limitText(capacity) }}</p>
      </div>
    </div>
  </section>
</template>
