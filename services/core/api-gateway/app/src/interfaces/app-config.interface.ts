export interface IAppConfig {
  port: number;
  dashboard: {
    url: string;
    origin: string;
    isHttps: boolean;
  };
  redis: {
    host: string;
    port: number;
  };
  email: {
    from: string;
  };
  defaultAdmin: {
    email: string;
    name: string;
  };
  refreshTokenExpiresIn: number;
  sandboxPassSecret: string;
  kafkaPassword: string;
  transportPrivateKey: string;
}
