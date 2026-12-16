import { SERVICE_NAME } from '@/constants/service.constants';
import { IAppConfig } from '@/interfaces/app-config.interface';

const appConfig: IAppConfig = {
  app: {
    port: Number(process.env.PORT),
    host: process.env.HOST || SERVICE_NAME,
  },
  bullDb: {
    host: process.env.BULL_DB_HOST || 'deployer-bull-db',
    port: Number(process.env.BULL_DB_PORT),
  },
  db: {
    user: process.env.DB_USER || '',
    password: process.env.DB_PASSWORD || '',
    host: process.env.DB_HOST || '',
    name: process.env.DB_NAME || '',
  },
  kafka: {
    password: process.env.KAFKA_PASSWORD || '',
  },
};

export default Object.freeze(appConfig);
