import {
  GetServiceDTO,
  GetServiceDTOSchema,
  ServiceDTO,
  ServiceDTOSchema,
  DeregisterServiceDTO,
  DeregisterServiceDTOSchema,
  ServiceDiscoveryAction,
} from '@spalx/service-discovery-pkg';
import { CorrelatedMessage } from '@spalx/transport-pkg';
import { ForbiddenError } from '@spalx/rest-pkg';
import { logger } from '@spalx/common-loggers-pkg';

import serviceDiscoveryService from '@/services/service-discovery.service';
import { SERVICE_NAME_PATTERN } from '@/common/constants/service-name.constants';

class ServiceDiscoveryController {
  async getService(req: CorrelatedMessage<GetServiceDTO>): Promise<ServiceDTO> {
    GetServiceDTOSchema.parse(req.data);

    return await serviceDiscoveryService.getService(req.data);
  }

  async registerService(req: CorrelatedMessage<ServiceDTO>, caller?: string): Promise<void> {
    ServiceDTOSchema.parse(req.data);
    this.assertOwnEntry(ServiceDiscoveryAction.RegisterService, req.data.service_name, caller);

    await serviceDiscoveryService.registerService(req.data);
  }

  async deregisterService(req: CorrelatedMessage<DeregisterServiceDTO>, caller?: string): Promise<void> {
    DeregisterServiceDTOSchema.parse(req.data);
    this.assertOwnEntry(ServiceDiscoveryAction.DeregisterService, req.data.service_name, caller);

    await serviceDiscoveryService.deregisterService(req.data);
  }

  async serviceHeartbeat(req: CorrelatedMessage<ServiceDTO>, caller?: string): Promise<void> {
    ServiceDTOSchema.parse(req.data);
    this.assertOwnEntry(ServiceDiscoveryAction.ServiceHeartbeat, req.data.service_name, caller);

    await serviceDiscoveryService.serviceHeartbeat(req.data);
  }

  // The caller is the service whose signature the transport verified. Without one, nothing proves who is asking.
  private assertOwnEntry(action: string, serviceName: string, caller: string | undefined): void {
    if (caller === serviceName) {
      return;
    }

    const loggedName = SERVICE_NAME_PATTERN.test(serviceName) ? serviceName : '?';
    logger.warn(`Registration refused: ${caller ?? '-'} ${action} ${loggedName}`);
    throw new ForbiddenError('A service may register only its own name');
  }
}

export default new ServiceDiscoveryController();
