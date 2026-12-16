import BaseCommand from '@/commands/base.command';
import dataSetController from '@/controllers/data-set.controller';
import { DataSetsDTO } from '@/dto/data-set.dto';

export default class GetDataSetsCommand extends BaseCommand {
  async execute(): Promise<DataSetsDTO> {
    return await dataSetController.getDataSets();
  }
}
