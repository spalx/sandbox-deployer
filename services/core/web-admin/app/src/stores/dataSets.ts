import { defineStore } from 'pinia';

import sandboxesService from '@/services/Sandboxes';
import type { IDataSet } from '@/types/sandbox';

interface DataSetsState {
  dataSets: IDataSet[];
  isLoaded: boolean;
  error: string;
}

export const useDataSetsStore = defineStore('dataSets', {
  state: (): DataSetsState => ({ dataSets: [], isLoaded: false, error: '' }),

  getters: {
    // With the name of one that is not loaded, or no longer on the server.
    titlesOf: (state) => (names: string[]) =>
      new Intl.ListFormat('en').format(
        names.map((name) => state.dataSets.find((dataSet) => dataSet.name === name)?.title ?? name)
      ),
  },

  actions: {
    async fetch(): Promise<void> {
      const result = await sandboxesService.getDataSets();
      this.error = result.message;
      if (!result.success) return;
      this.dataSets = result.data;
      this.isLoaded = true;
    },
  },
});
