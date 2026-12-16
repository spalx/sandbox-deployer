import { watch } from 'vue';
import {
  createRouter,
  createWebHistory,
  type RouteLocationNormalized,
  type RouteRecordRaw,
  type Router,
} from 'vue-router';

import { APP_NAME } from '@/common/app-name';
import { internalPath } from '@/common/url';
import { useAuthStore } from '@/stores/auth';

export const routes: RouteRecordRaw[] = [
  {
    path: '/sign-in',
    name: 'sign-in',
    component: () => import('@/views/auth/SignIn.vue'),
    meta: { title: 'Sign in' },
  },
  {
    path: '/',
    component: () => import('@/layouts/Default.vue'),
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        name: 'dashboard',
        component: () => import('@/views/Dashboard.vue'),
        meta: { title: 'Sandboxes' },
      },
      {
        path: 'sandboxes/:id',
        name: 'sandbox',
        component: () => import('@/views/SandboxDetails.vue'),
        props: true,
        meta: { title: 'Sandbox' },
      },
      {
        path: 'users',
        name: 'users',
        component: () => import('@/views/Users.vue'),
        meta: { title: 'Users', requiresAdmin: true },
      },
    ],
  },
  { path: '/:unknown(.*)*', redirect: { name: 'dashboard' } },
];

export async function guard(to: RouteLocationNormalized) {
  const authStore = useAuthStore();
  await authStore.restore();
  // The app shows why, in place of any page.
  if (authStore.unreachable) return false;

  if (to.meta.requiresAuth && !authStore.isSignedIn) {
    return { name: 'sign-in', query: to.fullPath === '/' ? {} : { redirect: to.fullPath } };
  }
  if (to.name === 'sign-in' && authStore.isSignedIn) return internalPath(to.query.redirect);
  if (to.meta.requiresAdmin && !authStore.isAdmin) return { name: 'dashboard' };
  return true;
}

// Leaves a protected page as soon as its session ends, whatever ended it.
export function leaveWhenSignedOut(router: Router): void {
  const authStore = useAuthStore();
  watch(
    () => authStore.isSignedIn,
    (isSignedIn) => {
      const { meta, fullPath } = router.currentRoute.value;
      if (isSignedIn || !meta.requiresAuth) return;
      void router.replace({ name: 'sign-in', query: authStore.expired ? { redirect: fullPath } : {} });
    }
  );
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
});

router.beforeEach(guard);
router.afterEach((to) => {
  const { title } = to.meta;
  document.title = title && title !== APP_NAME ? `${title} · ${APP_NAME}` : APP_NAME;
});

export default router;
