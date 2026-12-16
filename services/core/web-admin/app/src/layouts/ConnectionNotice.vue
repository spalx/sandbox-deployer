<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue';

import { useConnectionStore } from '@/stores/connection';

const SHOW_AFTER_MS = 5000;

const connectionStore = useConnectionStore();
const visible = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;

// A short interruption repairs itself before anyone needs to know.
watch(
  () => connectionStore.connected,
  (connected) => {
    clearTimeout(timer);
    visible.value = false;
    if (!connected) timer = setTimeout(() => (visible.value = true), SHOW_AFTER_MS);
  },
  { immediate: true }
);
onUnmounted(() => clearTimeout(timer));
</script>

<template>
  <p
    v-if="visible"
    role="status"
    data-testid="connection-notice"
    class="border-b border-line bg-warn-soft px-4 py-2 text-center text-sm"
  >
    Live updates are interrupted. What you see may be out of date until the connection is back.
  </p>
</template>
