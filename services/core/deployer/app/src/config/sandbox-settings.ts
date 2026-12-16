import { SandboxSettings } from '@/interfaces/sandbox-settings.interface';
import { sandboxSettingsSchema } from '@/validators/sandbox-settings.schema';

// An empty value counts as missing, as a line left blank in the .env file is.
export function loadSandboxSettings(env: NodeJS.ProcessEnv = process.env): SandboxSettings {
  const given = Object.fromEntries(Object.entries(env).filter(([, value]) => value?.trim()));
  const parsed = sandboxSettingsSchema.safeParse(given);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`);
    throw new Error(`The settings are not valid: ${problems.join('; ')}`);
  }
  return parsed.data;
}
