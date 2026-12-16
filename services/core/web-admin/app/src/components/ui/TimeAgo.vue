<script setup lang="ts">
import { fullTime, timeAgo } from '@/common/time';
import { useNow } from '@/composables/useNow';

interface Props {
  time: string;
}

const { time } = defineProps<Props>();

const now = useNow(30_000);
</script>

<template>
  <time :datetime="time" :title="fullTime(time)">{{ timeAgo(time, now) }}</time>
</template>
