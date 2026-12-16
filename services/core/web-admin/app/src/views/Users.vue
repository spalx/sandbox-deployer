<script setup lang="ts">
import { onMounted, ref } from 'vue';
import Button from 'primevue/button';
import Message from 'primevue/message';
import Skeleton from 'primevue/skeleton';

import AddUserDialog from '@/components/users/AddUserDialog.vue';
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue';
import type Result from '@/common/Result';
import { useNotify } from '@/composables/useNotify';
import usersService from '@/services/Users';
import { useAuthStore } from '@/stores/auth';
import type { IUser } from '@/types/user';

const authStore = useAuthStore();
const { notifySuccess } = useNotify();

const users = ref<IUser[]>([]);
const loading = ref(true);
const error = ref('');
const addVisible = ref(false);
const removeVisible = ref(false);
const leaving = ref<IUser | null>(null);

async function load() {
  loading.value = true;
  const result = await usersService.getUsers();
  loading.value = false;
  error.value = result.message;
  if (result.success) users.value = result.data;
}

function askRemoval(user: IUser) {
  leaving.value = user;
  removeVisible.value = true;
}

function handleAdded(user: IUser) {
  users.value = [...users.value, user];
  notifySuccess(`${user.name} can now sign in`);
}

async function remove(): Promise<Result<unknown>> {
  const id = leaving.value?.id ?? '';
  const result = await usersService.deleteUser(id);
  if (result.success) users.value = users.value.filter((user) => user.id !== id);
  return result;
}

onMounted(load);
</script>

<template>
  <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
    <h1>Users</h1>
    <Button icon="pi pi-plus" label="Add user" data-testid="add-user" @click="addVisible = true" />
  </div>

  <Skeleton v-if="loading" class="h-48 w-full" />
  <Message v-else-if="error" severity="error" icon="pi pi-exclamation-circle" data-testid="users-error">
    The users were not loaded. {{ error }}
    <Button text size="small" label="Load again" class="-ml-3" @click="load" />
  </Message>
  <ul v-else class="divide-y divide-line rounded-lg border border-line bg-panel">
    <li
      v-for="user in users"
      :key="user.id"
      class="flex items-center justify-between gap-4 px-5 py-3.5"
      data-testid="user-row"
    >
      <div class="min-w-0">
        <p class="font-medium wrap-anywhere">
          {{ user.name }}
          <span v-if="user.id === authStore.user?.id" class="font-normal text-ink-soft">(you)</span>
        </p>
        <p class="text-sm wrap-anywhere text-ink-soft">
          {{ user.email }}<template v-if="user.is_admin"> · Administrator</template>
        </p>
      </div>
      <Button
        v-if="user.id !== authStore.user?.id"
        text
        size="small"
        severity="danger"
        label="Remove"
        :aria-label="`Remove ${user.name}`"
        data-testid="remove-user"
        @click="askRemoval(user)"
      />
    </li>
  </ul>

  <AddUserDialog v-model:visible="addVisible" @added="handleAdded" />
  <ConfirmDialog
    v-model:visible="removeVisible"
    header="Remove this user"
    confirm-label="Remove user"
    severity="danger"
    :action="remove"
  >
    <p>
      <strong class="wrap-anywhere">{{ leaving?.name }}</strong> can no longer sign in, and all their sandboxes are
      destroyed with their data. This cannot be undone.
    </p>
  </ConfirmDialog>
</template>
