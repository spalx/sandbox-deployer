<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useTemplateRef } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import useVuelidate from '@vuelidate/core';
import { email as isEmail, helpers, required } from '@vuelidate/validators';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';

import { APP_NAME } from '@/common/app-name';
import { internalPath } from '@/common/url';
import { useNow } from '@/composables/useNow';
import authService from '@/services/Auth';
import { useAuthStore } from '@/stores/auth';

const RESEND_AFTER_MS = 30_000;

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const now = useNow(1000);

const step = ref<'email' | 'code'>('email');
const email = ref('');
const code = ref('');
const challengeId = ref('');
const sentAt = ref(0);
const loading = ref(false);
const resending = ref(false);
const error = ref('');
const resent = ref(false);
const emailInput = useTemplateRef<{ $el: HTMLElement }>('emailInput');
const codeInput = useTemplateRef<{ $el: HTMLElement }>('codeInput');

const emailRules = useVuelidate(
  {
    email: {
      required: helpers.withMessage('Enter your email address.', required),
      isEmail: helpers.withMessage('This is not a full email address, such as name@company.com.', isEmail),
    },
  },
  { email },
  { $scope: false }
);
const codeRules = useVuelidate(
  { code: { required: helpers.withMessage('Enter the code from the email.', required) } },
  { code },
  { $scope: false }
);

const resendIn = computed(() => Math.max(0, Math.ceil((sentAt.value + RESEND_AFTER_MS - now.value) / 1000)));

async function focus(input: typeof emailInput | typeof codeInput) {
  await nextTick();
  input.value?.$el.focus();
}

async function sendCode(): Promise<boolean> {
  error.value = '';
  const result = await authService.requestCode(email.value.trim().toLowerCase());
  if (!result.success) {
    error.value = result.message;
    return false;
  }
  challengeId.value = result.data;
  sentAt.value = Date.now();
  return true;
}

async function submitEmail() {
  if (!(await emailRules.value.$validate())) return focus(emailInput);

  loading.value = true;
  const sent = await sendCode();
  loading.value = false;
  if (!sent) return;

  step.value = 'code';
  resent.value = false;
  code.value = '';
  codeRules.value.$reset();
  await focus(codeInput);
}

async function resend() {
  resending.value = true;
  resent.value = await sendCode();
  resending.value = false;
  if (resent.value) code.value = '';
  await focus(codeInput);
}

async function submitCode() {
  if (!(await codeRules.value.$validate())) return focus(codeInput);

  error.value = '';
  resent.value = false;
  loading.value = true;
  const result = await authStore.signIn({ challenge_id: challengeId.value, mfa_code: code.value.replace(/\s/g, '') });
  if (result.success) {
    await router.replace(internalPath(route.query.redirect));
    return;
  }
  loading.value = false;
  const isRefused = [400, 401, 403, 404].includes(result.status ?? 0);
  error.value = isRefused ? 'This code is wrong or has expired. Check it, or send a new one.' : result.message;
  await focus(codeInput);
}

function changeEmail() {
  step.value = 'email';
  error.value = '';
  void focus(emailInput);
}

onMounted(() => focus(emailInput));
</script>

<template>
  <main class="flex min-h-dvh items-start justify-center px-4 pt-[16vh] pb-8">
    <div class="w-full max-w-sm">
      <div class="mb-6 flex items-center gap-3">
        <img src="/icon.svg" alt="" class="size-9" />
        <h1 data-testid="app-name">{{ APP_NAME }}</h1>
      </div>

      <Message
        v-if="authStore.expired && step === 'email'"
        severity="warn"
        icon="pi pi-clock"
        class="mb-4"
        data-testid="session-expired"
      >
        Your session has ended. Sign in again to continue.
      </Message>

      <form
        v-if="step === 'email'"
        novalidate
        class="space-y-4 rounded-lg border border-line bg-panel p-5 sm:p-6"
        @submit.prevent="submitEmail"
      >
        <div>
          <label for="email" class="mb-1.5 block font-medium">Email address</label>
          <InputText
            id="email"
            ref="emailInput"
            v-model="email"
            type="email"
            autocomplete="email"
            autocapitalize="none"
            :invalid="emailRules.email.$error"
            :aria-describedby="emailRules.email.$error ? 'email-error' : 'email-hint'"
            data-testid="sign-in-email"
          />
          <p v-if="emailRules.email.$error" id="email-error" class="mt-1.5 text-sm text-bad" data-testid="email-error">
            {{ emailRules.email.$errors[0].$message }}
          </p>
          <p v-else id="email-hint" class="mt-1.5 text-sm text-ink-soft">We email you a code. There is no password.</p>
        </div>
        <Message v-if="error" severity="error" icon="pi pi-exclamation-circle" data-testid="sign-in-error">
          {{ error }}
        </Message>
        <Button
          type="submit"
          label="Email me a code"
          class="w-full"
          :loading="loading"
          :disabled="loading"
          data-testid="sign-in-submit"
        />
      </form>

      <form
        v-else
        novalidate
        class="space-y-4 rounded-lg border border-line bg-panel p-5 sm:p-6"
        @submit.prevent="submitCode"
      >
        <p class="wrap-anywhere text-ink-soft">
          If <strong class="font-semibold text-ink">{{ email.trim() }}</strong> has an account, a code is on its way.
        </p>
        <div>
          <label for="code" class="mb-1.5 block font-medium">Code</label>
          <InputText
            id="code"
            ref="codeInput"
            v-model="code"
            inputmode="numeric"
            autocomplete="one-time-code"
            class="font-mono text-lg tracking-widest"
            :invalid="codeRules.code.$error || !!error"
            :aria-describedby="codeRules.code.$error ? 'code-error' : undefined"
            data-testid="sign-in-code"
          />
          <p v-if="codeRules.code.$error" id="code-error" class="mt-1.5 text-sm text-bad" data-testid="code-error">
            {{ codeRules.code.$errors[0].$message }}
          </p>
        </div>
        <Message v-if="error" severity="error" icon="pi pi-exclamation-circle" data-testid="sign-in-error">
          {{ error }}
        </Message>
        <Button
          type="submit"
          label="Sign in"
          class="w-full"
          :loading="loading"
          :disabled="loading"
          data-testid="sign-in-submit"
        />
        <div class="-mx-3 -mb-2 flex flex-wrap justify-between">
          <Button
            type="button"
            text
            size="small"
            :label="resendIn ? `Send a new code in ${resendIn} s` : 'Send a new code'"
            :disabled="resendIn > 0 || resending"
            data-testid="resend-code"
            @click="resend"
          />
          <Button
            type="button"
            text
            size="small"
            label="Change email"
            data-testid="change-email"
            @click="changeEmail"
          />
        </div>
        <p role="status" class="text-sm text-ink-soft empty:hidden" data-testid="code-resent">
          {{ resent ? 'A new code is on its way. The earlier one no longer works.' : '' }}
        </p>
      </form>
    </div>
  </main>
</template>
