<script setup lang="ts">
import { computed } from 'vue';

import type { ISpots } from '@/common/capacity';

interface Props {
  spots: ISpots;
}

const { spots } = defineProps<Props>();

const MAX_SEPARATE_SPOTS = 24;

const PARTS: { key: keyof ISpots; label: string; fill: string }[] = [
  { key: 'yours', label: 'Yours', fill: 'bg-accent' },
  { key: 'others', label: 'Other users', fill: 'bg-accent-mid' },
  { key: 'free', label: 'Free', fill: 'border border-edge bg-panel' },
];

// One block a spot while blocks stay wide enough to count, then one block a part.
const blocks = computed(() => {
  const isSeparate = spots.yours + spots.others + spots.free <= MAX_SEPARATE_SPOTS;
  return PARTS.filter(({ key }) => spots[key] > 0).flatMap(({ key, fill }) =>
    isSeparate
      ? Array.from({ length: spots[key] }, (_, index) => ({ id: `${key}-${index}`, fill, size: 1 }))
      : [{ id: key, fill, size: spots[key] }]
  );
});
</script>

<template>
  <div>
    <div class="flex h-3 gap-0.5" aria-hidden="true" data-testid="spots-meter">
      <span
        v-for="block in blocks"
        :key="block.id"
        class="min-w-1 rounded-sm transition-colors duration-300"
        :class="block.fill"
        :style="{ flex: block.size }"
      />
    </div>
    <dl class="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-sm">
      <div v-for="part in PARTS" :key="part.key" class="flex items-center gap-2">
        <span class="size-2.5 rounded-xs" :class="part.fill" aria-hidden="true" />
        <dt class="text-ink-soft">{{ part.label }}</dt>
        <dd class="font-semibold tabular-nums" :data-testid="`spots-${part.key}`">{{ spots[part.key] }}</dd>
      </div>
    </dl>
  </div>
</template>
