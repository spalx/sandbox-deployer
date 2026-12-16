import { onMounted, onUnmounted, ref, shallowRef, type Ref } from 'vue';

import { mergeParts } from '@/common/log-parts';
import { socket } from '@/plugins/socket';
import sandboxesService from '@/services/Sandboxes';
import type { ILogEvent, ILogPart } from '@/types/sandbox';

interface DeploymentLog {
  parts: Ref<ILogPart[]>;
  loading: Ref<boolean>;
  error: Ref<string>;
  // Fetches what is missing, and moves to a newer deployment when there is one.
  sync: () => Promise<void>;
}

export function useDeploymentLog(sandboxId: string): DeploymentLog {
  const parts = shallowRef<ILogPart[]>([]);
  const loading = ref(true);
  const error = ref('');
  const replaced = new Set<string>();
  let deploymentId: string | null = null;
  // Nothing up to this sequence is missing. Null until the server has answered for this deployment.
  let completeTo: number | null = null;
  let syncing: Promise<void> | null = null;
  let syncAgain = false;

  function show(id: string, incoming: ILogPart[]): void {
    if (id !== deploymentId) {
      if (deploymentId) replaced.add(deploymentId);
      deploymentId = id;
      completeTo = null;
      parts.value = [];
    }
    parts.value = mergeParts(parts.value, incoming);
  }

  async function fetchMissing(): Promise<void> {
    const after = completeTo ?? undefined;
    const result = await sandboxesService.getLog(sandboxId, after);
    error.value = result.message;
    if (!result.success || replaced.has(result.data.deployment_id)) return;

    const { deployment_id, parts: fetched } = result.data;
    show(deployment_id, fetched);
    if (after !== undefined && completeTo === null) {
      // "after" counted in the deployment before this one, so the start of this one may be missing.
      syncAgain = true;
      return;
    }
    completeTo = Math.max(completeTo ?? 0, fetched.at(-1)?.sequence ?? 0);
  }

  async function run(): Promise<void> {
    do {
      syncAgain = false;
      await fetchMissing();
    } while (syncAgain);
    loading.value = false;
  }

  function sync(): Promise<void> {
    if (syncing) syncAgain = true;
    syncing ??= run().finally(() => (syncing = null));
    return syncing;
  }

  function receive(part: ILogEvent): void {
    if (part.sandbox_id !== sandboxId || replaced.has(part.deployment_id)) return;

    show(part.deployment_id, [{ sequence: part.sequence, text: part.text }]);
    if (completeTo !== null && part.sequence <= completeTo + 1) {
      completeTo = Math.max(completeTo, part.sequence);
    } else {
      void sync();
    }
  }

  onMounted(() => {
    socket.on('sandbox.log', receive);
    socket.on('connect', sync);
    void sync();
  });
  onUnmounted(() => {
    socket.off('sandbox.log', receive);
    socket.off('connect', sync);
  });

  return { parts, loading, error, sync };
}
