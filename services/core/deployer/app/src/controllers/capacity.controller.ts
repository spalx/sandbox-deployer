import { CapacityDTO } from '@/dto/capacity.dto';
import capacityService from '@/services/capacity/capacity.service';

class CapacityController {
  async getCapacity(): Promise<CapacityDTO> {
    return await capacityService.getCapacity();
  }
}

export default new CapacityController();
