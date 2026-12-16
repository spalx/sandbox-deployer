import BaseCommand from '@/commands/base.command';
import capacityController from '@/controllers/capacity.controller';
import { CapacityDTO } from '@/dto/capacity.dto';

export default class GetCapacityCommand extends BaseCommand {
  async execute(): Promise<CapacityDTO> {
    return await capacityController.getCapacity();
  }
}
