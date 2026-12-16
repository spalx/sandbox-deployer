import { z } from 'zod';

import { IAppConfig } from '@/interfaces/app-config.interface';

const EXAMPLE_SECRET_PREFIX = 'replace-with';

const environmentSchema = z.object({
  PORT: z.coerce.number().int().positive(),
  DASHBOARD_URL: z.url({ protocol: /^https?$/ }),
  REDIS_HOST: z.string().min(1),
  REDIS_PORT: z.coerce.number().int().positive(),
  EMAIL_FROM: z.string().min(1),
  DEFAULT_ADMIN_EMAIL: z.string().trim().toLowerCase().pipe(z.email()),
  DEFAULT_ADMIN_NAME: z.string().trim().min(1),
  REFRESH_TOKEN_EXPIRES_IN: z.coerce.number().int().positive(),
  SANDBOX_PASS_SECRET: z
    .string()
    .min(32)
    .refine((secret) => !secret.startsWith(EXAMPLE_SECRET_PREFIX)),
  KAFKA_PASSWORD: z.string().min(1),
  TRANSPORT_PRIVATE_KEY: z.string().min(1),
});

// Names every setting that is missing or wrong, and never prints a value.
export function loadAppConfig(env: NodeJS.ProcessEnv): IAppConfig {
  const parsed = environmentSchema.safeParse(env);
  if (!parsed.success) {
    const names = Array.from(new Set(parsed.error.issues.map((issue) => String(issue.path[0]))));
    throw new Error(`Settings are missing or not valid: ${names.join(', ')}`);
  }

  const settings = parsed.data;
  const dashboardUrl = new URL(settings.DASHBOARD_URL);

  return {
    port: settings.PORT,
    dashboard: {
      url: settings.DASHBOARD_URL,
      origin: dashboardUrl.origin,
      isHttps: dashboardUrl.protocol === 'https:',
    },
    redis: { host: settings.REDIS_HOST, port: settings.REDIS_PORT },
    email: { from: settings.EMAIL_FROM },
    defaultAdmin: { email: settings.DEFAULT_ADMIN_EMAIL, name: settings.DEFAULT_ADMIN_NAME },
    refreshTokenExpiresIn: settings.REFRESH_TOKEN_EXPIRES_IN,
    sandboxPassSecret: settings.SANDBOX_PASS_SECRET,
    kafkaPassword: settings.KAFKA_PASSWORD,
    transportPrivateKey: settings.TRANSPORT_PRIVATE_KEY,
  };
}

export default Object.freeze(loadAppConfig(process.env));
