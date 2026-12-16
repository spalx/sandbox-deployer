<script setup lang="ts">
import AppHeader from '@/layouts/AppHeader.vue';
import ConnectionNotice from '@/layouts/ConnectionNotice.vue';
</script>

<template>
  <div class="min-h-dvh">
    <a
      href="#content"
      class="sr-only rounded-md bg-panel px-4 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-10"
    >
      Skip to content
    </a>
    <AppHeader />
    <ConnectionNotice />
    <main id="content" tabindex="-1" class="mx-auto w-full max-w-6xl px-4 py-6 outline-none sm:px-6 sm:py-8">
      <RouterView />
    </main>
  </div>
</template>
