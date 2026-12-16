<script setup lang="ts">
import { computed, ref } from 'vue';
import Button from 'primevue/button';
import Menu from 'primevue/menu';
import type { MenuItem } from 'primevue/menuitem';

import { APP_NAME } from '@/common/app-name';
import { theme, toggleTheme } from '@/common/theme';
import { useNotify } from '@/composables/useNotify';
import { useAuthStore } from '@/stores/auth';

const authStore = useAuthStore();
const { notifyError } = useNotify();

const accountMenu = ref<InstanceType<typeof Menu> | null>(null);

const items = computed<MenuItem[]>(() => [
  {
    label: theme.value === 'dark' ? 'Use light theme' : 'Use dark theme',
    icon: theme.value === 'dark' ? 'pi pi-sun' : 'pi pi-moon',
    command: toggleTheme,
  },
  { separator: true },
  { label: 'Sign out', icon: 'pi pi-sign-out', command: signOut },
]);

async function signOut() {
  const result = await authStore.signOut();
  if (!result.success && authStore.isSignedIn) notifyError('You are still signed in', result.message);
}
</script>

<template>
  <header class="border-b border-line bg-panel">
    <div class="mx-auto flex h-14 w-full max-w-6xl items-center gap-2 px-4 sm:gap-6 sm:px-6">
      <RouterLink :to="{ name: 'dashboard' }" class="flex min-w-0 items-center gap-2.5 font-semibold">
        <img src="/icon.svg" alt="" class="size-7 shrink-0" />
        <span class="truncate" :class="{ 'max-sm:sr-only': authStore.isAdmin }" data-testid="app-name">{{
          APP_NAME
        }}</span>
      </RouterLink>

      <nav v-if="authStore.isAdmin" aria-label="Main" class="flex h-full" data-testid="main-nav">
        <RouterLink
          v-for="link in [
            { name: 'dashboard', label: 'Dashboard' },
            { name: 'users', label: 'Users' },
          ]"
          :key="link.name"
          :to="{ name: link.name }"
          class="flex items-center border-y-2 border-transparent px-3 text-ink-soft hover:text-ink"
          exact-active-class="border-b-accent! text-ink!"
        >
          {{ link.label }}
        </RouterLink>
      </nav>

      <Button
        text
        size="small"
        icon="pi pi-user"
        :label="authStore.user?.name"
        class="ml-auto max-w-48 *:data-[pc-section=label]:truncate"
        aria-haspopup="true"
        data-testid="account-menu"
        @click="accountMenu?.toggle($event)"
      />
      <Menu ref="accountMenu" :model="items" popup aria-label="Account">
        <template #start>
          <p class="border-b border-line px-3 pt-2 pb-3 text-sm wrap-anywhere text-ink-soft">
            {{ authStore.user?.email }}
          </p>
        </template>
      </Menu>
    </div>
  </header>
</template>
