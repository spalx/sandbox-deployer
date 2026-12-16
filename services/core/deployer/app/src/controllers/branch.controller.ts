import { BranchesDTO } from '@/dto/branch.dto';
import gitService from '@/services/git/git.service';

class BranchController {
  async getBranches(): Promise<BranchesDTO> {
    return await gitService.getBranches();
  }
}

export default new BranchController();
