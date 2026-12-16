import { DataSetsDTO } from '@/dto/data-set.dto';
import dataSetService from '@/services/data-set/data-set.service';

class DataSetController {
  async getDataSets(): Promise<DataSetsDTO> {
    return { data_sets: await dataSetService.getDataSets() };
  }
}

export default new DataSetController();
