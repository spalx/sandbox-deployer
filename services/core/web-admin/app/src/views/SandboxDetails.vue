<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import Button from 'primevue/button';
import Message from 'primevue/message';
import Skeleton from 'primevue/skeleton';

import DeploymentLog from '@/components/sandboxes/DeploymentLog.vue';
import SandboxActions from '@/components/sandboxes/SandboxActions.vue';
import SandboxStatus from '@/components/sandboxes/SandboxStatus.vue';
import VisibilityControl from '@/components/sandboxes/VisibilityControl.vue';
import ElapsedTime from '@/components/ui/ElapsedTime.vue';
import TimeAgo from '@/components/ui/TimeAgo.vue';
import { isInProgress, shortCommit } from '@/common/sandbox';
import { isHttpUrl } from '@/common/url';
import { useDataSetsStore } from '@/stores/dataSets';
import { useSandboxesStore } from '@/stores/sandboxes';

interface Props {
  id: string;
}

const { id } = defineProps<Props>();

const sandboxesStore = useSandboxesStore();
const dataSetsStore = useDataSetsStore();

const sandbox = computed(() => sandboxesStore.byId[id]);
const startedAt = computed(() => sandboxesStore.startedAt[id]);
const address = computed(() => (isHttpUrl(sandbox.value?.url) ? new URL(sandbox.value.url).host : ''));
const loading = ref(false);
const wasShown = ref(false);
const isMissing = ref(false);
const error = ref('');

async function load() {
  loading.value = true;
  const result = await sandboxesStore.fetchOne(id);
  loading.value = false;
  isMissing.value = result.status === 404;
  error.value = isMissing.value ? '' : result.message;
}

watch(
  () => id,
  () => {
    wasShown.value = false;
    void load();
  },
  { immediate: true }
);
onMounted(() => dataSetsStore.fetch());
watch(sandbox, (shown) => (wasShown.value ||= !!shown), { immediate: true });
</script>

<template>
  <RouterLink
    :to="{ name: 'dashboard' }"
    class="-ml-2 inline-flex h-9 items-center gap-2 rounded-md px-2 text-accent hover:bg-accent-soft"
  >
    <i class="pi pi-arrow-left text-xs" aria-hidden="true" />
    All sandboxes
  </RouterLink>

  <template v-if="sandbox">
    <header class="mt-3 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
      <div class="min-w-0">
        <h1 class="font-mono text-xl! font-bold! wrap-anywhere" data-testid="sandbox-branch">{{ sandbox.branch }}</h1>
        <p class="mt-2 flex flex-wrap items-center gap-x-3">
          <SandboxStatus :status="sandbox.status" />
          <ElapsedTime v-if="startedAt" :since="startedAt" class="text-ink-soft" />
        </p>
      </div>
      <SandboxActions :sandbox="sandbox" />
    </header>

    <p v-if="isInProgress(sandbox.status)" class="mt-4 max-w-prose text-ink-soft" data-testid="progress-hint">
      A first deployment builds everything and can take many minutes. You can leave this page; the deployment goes on.
    </p>
    <Message
      v-if="sandbox.status === 'failed'"
      severity="error"
      icon="pi pi-times-circle"
      class="mt-4"
      data-testid="status-reason"
    >
      <strong class="font-semibold">The deployment failed.</strong>
      {{ sandbox.status_reason || 'The log below shows how far it came.' }}
    </Message>

    <dl class="mt-5 flex flex-wrap items-center gap-x-10 gap-y-4 border-y border-line py-4">
      <div v-if="sandbox.commit">
        <dt class="text-sm text-ink-soft">Commit</dt>
        <dd class="font-mono" :title="sandbox.commit" data-testid="sandbox-commit">
          {{ shortCommit(sandbox.commit) }}
        </dd>
      </div>
      <div v-if="sandbox.data_sets.length">
        <dt class="text-sm text-ink-soft">Starting data</dt>
        <dd class="wrap-anywhere" data-testid="sandbox-data-sets">{{ dataSetsStore.titlesOf(sandbox.data_sets) }}</dd>
      </div>
      <div>
        <dt class="text-sm text-ink-soft">Owner</dt>
        <dd class="wrap-anywhere" data-testid="sandbox-owner">
          {{ sandbox.is_owner ? 'You' : sandbox.owner.name }}
        </dd>
      </div>
      <div v-if="address" class="min-w-0">
        <dt class="text-sm text-ink-soft">Address</dt>
        <dd class="font-mono wrap-anywhere" data-testid="sandbox-address">{{ address }}</dd>
      </div>
      <div>
        <dt class="text-sm text-ink-soft">Changed</dt>
        <dd><TimeAgo :time="sandbox.updated_at" /></dd>
      </div>
      <div v-if="sandbox.is_owner" class="sm:ml-auto">
        <dt class="sr-only">Visibility</dt>
        <dd><VisibilityControl :sandbox="sandbox" /></dd>
      </div>
    </dl>

    <section v-if="sandbox.notes || sandbox.status !== 'failed'" aria-labelledby="notes-title" class="mt-6">
      <h2 id="notes-title">Notes</h2>
      <p
        v-if="sandbox.notes"
        class="mt-2 max-h-80 overflow-auto rounded-lg border border-line bg-panel px-5 py-4 font-mono text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere"
        data-testid="notes"
      >
        {{ sandbox.notes }}
      </p>
      <p v-else class="mt-1 text-ink-soft" data-testid="notes-empty">
        {{
          isInProgress(sandbox.status)
            ? 'What you need to use the sandbox, such as an account to sign in with, appears here when it is ready.'
            : 'The deployment left no notes.'
        }}
      </p>
    </section>

    <DeploymentLog :key="sandbox.id" :sandbox="sandbox" class="mt-6" />
  </template>

  <div v-else-if="loading" class="mt-4 space-y-4" data-testid="sandbox-loading">
    <span class="sr-only" role="status">Loading the sandbox</span>
    <Skeleton class="h-8 w-64" />
    <Skeleton class="h-72 w-full" />
  </div>

  <Message v-else-if="error" severity="error" icon="pi pi-exclamation-circle" class="mt-4" data-testid="sandbox-error">
    The sandbox was not loaded. {{ error }}
    <Button text size="small" label="Load again" class="-ml-3" @click="load" />
  </Message>

  <div v-else class="mt-6 max-w-prose" data-testid="sandbox-gone">
    <h1>{{ wasShown ? 'This sandbox is gone' : 'There is no such sandbox' }}</h1>
    <p class="mt-2 text-ink-soft">It was destroyed, or its owner no longer shares it.</p>
  </div>
</template>
