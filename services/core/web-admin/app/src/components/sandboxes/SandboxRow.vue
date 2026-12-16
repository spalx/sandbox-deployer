<script setup lang="ts">
import { computed } from 'vue';

import SandboxActions from './SandboxActions.vue';
import SandboxStatus from './SandboxStatus.vue';
import VisibilityControl from './VisibilityControl.vue';
import ElapsedTime from '@/components/ui/ElapsedTime.vue';
import TimeAgo from '@/components/ui/TimeAgo.vue';
import { shortCommit } from '@/common/sandbox';
import { useDataSetsStore } from '@/stores/dataSets';
import { useSandboxesStore } from '@/stores/sandboxes';
import type { ISandbox } from '@/types/sandbox';

interface Props {
  sandbox: ISandbox;
}

const { sandbox } = defineProps<Props>();

const sandboxesStore = useSandboxesStore();
const dataSetsStore = useDataSetsStore();
const startedAt = computed(() => sandboxesStore.startedAt[sandbox.id]);
</script>

<template>
  <li
    class="grid gap-x-6 gap-y-3 px-5 py-4 md:grid-cols-[8.5rem_minmax(0,1fr)_auto] md:items-center"
    data-testid="sandbox-row"
  >
    <div class="flex items-center gap-3 md:block">
      <SandboxStatus :status="sandbox.status" />
      <p v-if="startedAt" class="text-sm text-ink-soft md:pl-6"><ElapsedTime :since="startedAt" /></p>
    </div>

    <div class="min-w-0">
      <h3 class="font-mono font-bold wrap-anywhere" data-testid="sandbox-branch">{{ sandbox.branch }}</h3>
      <p class="mt-0.5 flex flex-wrap gap-x-4 text-sm text-ink-soft">
        <span v-if="sandbox.commit" class="font-mono" :title="sandbox.commit" data-testid="sandbox-commit">
          {{ shortCommit(sandbox.commit) }}
        </span>
        <span
          v-if="sandbox.data_sets.length"
          class="wrap-anywhere"
          title="Starting data"
          data-testid="sandbox-data-sets"
        >
          <i class="pi pi-database mr-1 text-xs" aria-hidden="true" />
          <span class="sr-only">Starting data: </span>{{ dataSetsStore.titlesOf(sandbox.data_sets) }}
        </span>
        <span class="wrap-anywhere" data-testid="sandbox-owner">{{
          sandbox.is_owner ? 'You' : sandbox.owner.name
        }}</span>
        <span>Changed <TimeAgo :time="sandbox.updated_at" /></span>
      </p>
      <p
        v-if="sandbox.status === 'failed' && sandbox.status_reason"
        class="mt-1.5 line-clamp-3 text-sm wrap-anywhere text-bad"
        data-testid="status-reason"
      >
        {{ sandbox.status_reason }}
      </p>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 md:justify-end">
      <VisibilityControl v-if="sandbox.is_owner" :sandbox="sandbox" class="text-sm max-md:basis-full" />
      <SandboxActions :sandbox="sandbox" class="md:min-w-[17.5rem] md:justify-end">
        <RouterLink
          :to="{ name: 'sandbox', params: { id: sandbox.id } }"
          class="inline-flex h-9 items-center rounded-md px-3 max-md:first:-ml-3 font-medium whitespace-nowrap text-accent hover:bg-accent-soft"
          :aria-label="`Log and notes of ${sandbox.branch}`"
          data-testid="log-and-notes"
        >
          Log and notes
        </RouterLink>
      </SandboxActions>
    </div>
  </li>
</template>
