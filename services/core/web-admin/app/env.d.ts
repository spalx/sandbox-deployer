/// <reference types="vite/client" />

import 'vue-router';

declare global {
  interface ImportMetaEnv {
    readonly VITE_APP_NAME?: string;
    readonly VITE_BACKEND_URL: string;
    readonly VITE_API_BASE_URL: string;
  }
}

declare module 'vue-router' {
  interface RouteMeta {
    title?: string;
    requiresAuth?: boolean;
    requiresAdmin?: boolean;
  }
}
