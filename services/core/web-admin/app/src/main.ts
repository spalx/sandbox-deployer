import { createApp } from 'vue';
import { createPinia } from 'pinia';

import App from './App.vue';
import router, { leaveWhenSignedOut } from './router';
import primevue from './plugins/primevue';
import socket from './plugins/socket';
import { applyTheme } from './common/theme';

import 'primeicons/primeicons.css';
import './assets/main.css';

applyTheme();

// A page opened before a new version was installed asks for files that are gone.
window.addEventListener('vite:preloadError', () => window.location.reload());

const app = createApp(App);

app.use(createPinia());
app.use(router);
leaveWhenSignedOut(router);
app.use(primevue);
// After pinia: the socket connects once the auth store holds a session.
app.use(socket);

app.mount('#app');
