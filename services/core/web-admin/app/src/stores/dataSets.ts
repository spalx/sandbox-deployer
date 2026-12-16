import { defineStore } from 'pinia';

import sandboxesService from '@/services/Sandboxes';
import type { IDataSet } from '@/types/sandbox';

interface DataSetsState {
  dataSets: IDataSet[];
  error: string;
}

export const useDataSetsStore = defineStore('dataSets', {
  state: (): DataSetsState => ({ dataSets: [], error: '' }),

  getters: {
    // The name of one that is not loaded, or no longer on the server.
    titleOf: (state) => (name: string) => state.dataSets.find((dataSet) => dataSet.name === name)?.title ?? name,
  },

  actions: {
    async fetch(): Promise<void> {
      const result = await sandboxesService.getDataSets();
      this.error = result.message;
      if (result.success) this.dataSets = result.data;
    },
  },
});
