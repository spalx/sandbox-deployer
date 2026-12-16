import { defineStore } from 'pinia';

import sandboxesService from '@/services/Sandboxes';
import type { ICapacity } from '@/types/capacity';

interface CapacityState {
  capacity: ICapacity | null;
  error: string;
}

export const useCapacityStore = defineStore('capacity', {
  state: (): CapacityState => ({ capacity: null, error: '' }),

  getters: {
    isFull: (state) => state.capacity !== null && state.capacity.free < 1,
  },

  actions: {
    async fetch(): Promise<void> {
      const result = await sandboxesService.getCapacity();
      this.error = result.message;
      if (result.success) this.apply(result.data);
    },

    apply(capacity: ICapacity): void {
      this.capacity = capacity;
      this.error = '';
    },
  },
});
