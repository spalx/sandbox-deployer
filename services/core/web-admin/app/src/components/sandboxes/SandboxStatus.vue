<script setup lang="ts">
import { computed } from 'vue';

import type { SandboxStatus } from '@/types/sandbox';

interface Props {
  status: SandboxStatus;
}

const { status } = defineProps<Props>();

const LOOKS: Record<SandboxStatus, { label: string; icon: string; colour: string }> = {
  queued: { label: 'Queued', icon: 'pi-clock', colour: 'text-ink-soft' },
  deploying: { label: 'Deploying', icon: 'pi-spinner animate-spin', colour: 'text-busy' },
  running: { label: 'Running', icon: 'pi-check-circle', colour: 'text-good' },
  failed: { label: 'Failed', icon: 'pi-times-circle', colour: 'text-bad' },
  destroying: { label: 'Destroying', icon: 'pi-trash', colour: 'text-ink-soft' },
};

const look = computed(() => LOOKS[status]);
</script>

<template>
  <span class="inline-flex items-center gap-2 font-semibold whitespace-nowrap" data-testid="sandbox-status">
    <i class="pi" :class="[look.icon, look.colour]" aria-hidden="true" />
    {{ look.label }}
  </span>
</template>
