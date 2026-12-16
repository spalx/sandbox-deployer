import { HTTPTransportAdapter } from '@spalx/http-transport-adapter';

import { GATEWAY_SERVICE_NAME } from '@/common/constants/service.constants';
import appConfig from '@/config/app.config';

// The gateway only sends internal calls, so it needs its own key and trusts no others.
export default new HTTPTransportAdapter(0, {
  serviceName: GATEWAY_SERVICE_NAME,
  privateKey: appConfig.transportPrivateKey,
});
