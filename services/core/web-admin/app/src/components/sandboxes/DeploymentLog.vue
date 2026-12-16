<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue';
import Button from 'primevue/button';

import { plainText } from '@/common/log-text';
import { isInProgress } from '@/common/sandbox';
import { useDeploymentLog } from '@/composables/useDeploymentLog';
import { useFollowEnd } from '@/composables/useFollowEnd';
import type { ISandbox } from '@/types/sandbox';

interface Props {
  sandbox: ISandbox;
}

const { sandbox } = defineProps<Props>();

const SHOWN_AT_FIRST = 1000;

const { parts, loading, error, sync } = useDeploymentLog(sandbox.id);
const showAll = ref(false);
const shown = computed(() => (showAll.value ? parts.value : parts.value.slice(-SHOWN_AT_FIRST)));

const viewport = useTemplateRef<HTMLElement>('viewport');
const { following, handleScroll, jumpToEnd } = useFollowEnd(viewport, shown);

// A new deployment starts an empty log before its first line arrives.
watch(
  () => sandbox.status,
  () => void sync()
);
</script>

<template>
  <section aria-labelledby="log-title" class="rounded-lg border border-line bg-panel">
    <div class="flex min-h-12 items-center justify-between gap-4 py-1.5 pr-2 pl-5">
      <h2 id="log-title">Deployment log</h2>
      <Button
        v-if="!following"
        text
        size="small"
        icon="pi pi-arrow-down"
        label="Jump to the end"
        data-testid="jump-to-end"
        @click="jumpToEnd"
      />
    </div>
    <p v-if="error" class="border-t border-line px-5 py-2 text-sm" role="alert" data-testid="log-error">
      <span class="text-bad">The log was not loaded.</span> {{ error }}
      <Button text size="small" label="Load again" @click="sync" />
    </p>
    <div
      ref="viewport"
      role="log"
      aria-live="off"
      aria-labelledby="log-title"
      tabindex="0"
      class="h-[60vh] min-h-72 overflow-auto rounded-b-lg border-t border-line bg-sunken px-5 py-4 font-mono text-[0.8125rem] leading-relaxed -outline-offset-2"
      data-testid="log"
      @scroll.passive="handleScroll"
    >
      <p v-if="!parts.length" class="font-sans text-sm text-ink-soft" data-testid="log-empty">
        <template v-if="loading">Loading the log</template>
        <template v-else-if="isInProgress(sandbox.status)">Waiting for the first line</template>
        <template v-else>This deployment left no log.</template>
      </p>
      <Button
        v-if="shown.length < parts.length"
        text
        size="small"
        label="Show the beginning"
        class="mb-2 font-sans"
        @click="showAll = true"
      />
      <pre
        class="whitespace-pre-wrap wrap-anywhere"
      ><span v-for="part in shown" :key="part.sequence">{{ plainText(part.text) }}</span></pre>
    </div>
  </section>
</template>
