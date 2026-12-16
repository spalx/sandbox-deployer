<script setup lang="ts">
import { duration } from '@/common/time';
import { useNow } from '@/composables/useNow';

interface Props {
  since: string;
}

const { since } = defineProps<Props>();

const now = useNow(1000);
</script>

<template>
  <span class="font-mono tabular-nums" role="timer" data-testid="elapsed">{{ duration(since, now) }}</span>
</template>
