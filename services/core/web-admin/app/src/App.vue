<script setup lang="ts">
import Button from 'primevue/button';
import Toast from 'primevue/toast';

import { useAuthStore } from '@/stores/auth';

const authStore = useAuthStore();

function reload() {
  window.location.reload();
}
</script>

<template>
  <main
    v-if="authStore.unreachable"
    data-testid="unreachable"
    class="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-4 p-6"
  >
    <h1>The server cannot be reached</h1>
    <p class="text-ink-soft">Your sandboxes are not affected. Check your connection, then try again.</p>
    <Button label="Try again" @click="reload" />
  </main>
  <RouterView v-else />
  <Toast position="bottom-right" />
</template>
