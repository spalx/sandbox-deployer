import BaseCommand from '@/commands/base.command';
import branchController from '@/controllers/branch.controller';
import { BranchesDTO } from '@/dto/branch.dto';

export default class GetBranchesCommand extends BaseCommand {
  async execute(): Promise<BranchesDTO> {
    return await branchController.getBranches();
  }
}
