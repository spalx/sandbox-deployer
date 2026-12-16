<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import useVuelidate from '@vuelidate/core';
import { email as isEmail, helpers, required } from '@vuelidate/validators';
import Button from 'primevue/button';
import Checkbox from 'primevue/checkbox';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';

import usersService from '@/services/Users';
import type { IUser } from '@/types/user';

const visible = defineModel<boolean>('visible', { required: true });
const emit = defineEmits<{ added: [user: IUser] }>();

const form = reactive({ name: '', email: '', is_admin: false });
const sending = ref(false);
const error = ref('');

const rules = useVuelidate(
  {
    name: { required: helpers.withMessage("Enter the person's name.", required) },
    email: {
      required: helpers.withMessage('Enter an email address.', required),
      isEmail: helpers.withMessage('This is not a full email address, such as name@company.com.', isEmail),
    },
  },
  form,
  { $scope: false }
);

const FIELDS = [
  { key: 'name', label: 'Name', type: 'text' },
  { key: 'email', label: 'Email address', type: 'email' },
] as const;

watch(visible, () => {
  Object.assign(form, { name: '', email: '', is_admin: false });
  error.value = '';
  rules.value.$reset();
});

async function add() {
  if (!(await rules.value.$validate())) return;

  sending.value = true;
  error.value = '';
  const result = await usersService.createUser({
    name: form.name.trim(),
    email: form.email.trim().toLowerCase(),
    is_admin: form.is_admin,
  });
  sending.value = false;
  if (!result.success) {
    error.value = result.message;
    return;
  }
  emit('added', result.data);
  visible.value = false;
}
</script>

<template>
  <Dialog v-model:visible="visible" modal :draggable="false" header="Add a user" data-testid="add-user-dialog">
    <form novalidate class="space-y-4" @submit.prevent="add">
      <div v-for="field in FIELDS" :key="field.key">
        <label :for="`user-${field.key}`" class="mb-1.5 block font-medium">{{ field.label }}</label>
        <InputText
          :id="`user-${field.key}`"
          v-model="form[field.key]"
          :type="field.type"
          autocomplete="off"
          :autofocus="field.key === 'name'"
          :invalid="rules[field.key].$error"
          :aria-describedby="rules[field.key].$error ? `user-${field.key}-error` : undefined"
          :data-testid="`user-${field.key}`"
        />
        <p
          v-if="rules[field.key].$error"
          :id="`user-${field.key}-error`"
          class="mt-1.5 text-sm text-bad"
          :data-testid="`user-${field.key}-error`"
        >
          {{ rules[field.key].$errors[0].$message }}
        </p>
      </div>

      <div class="flex gap-3">
        <Checkbox
          v-model="form.is_admin"
          binary
          input-id="user-admin"
          aria-describedby="user-admin-hint"
          class="mt-0.5"
          data-testid="user-admin"
        />
        <div>
          <label for="user-admin" class="cursor-pointer font-medium">Administrator</label>
          <p id="user-admin-hint" class="text-sm text-ink-soft">Can add and remove users.</p>
        </div>
      </div>

      <Message v-if="error" severity="error" icon="pi pi-exclamation-circle" data-testid="dialog-error">
        {{ error }}
      </Message>

      <div class="flex flex-wrap justify-end gap-2 pt-1">
        <Button type="button" outlined label="Cancel" @click="visible = false" />
        <Button type="submit" label="Add user" :loading="sending" :disabled="sending" data-testid="user-submit" />
      </div>
    </form>
  </Dialog>
</template>
