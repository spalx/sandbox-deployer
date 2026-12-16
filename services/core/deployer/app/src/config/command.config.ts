// What git and Docker's client need. The service's own secrets are not passed on to them.
const PASSED_VARIABLES = [
  'PATH',
  'HOME',
  'DOCKER_HOST',
  'DOCKER_CONFIG',
  'GIT_CONFIG_GLOBAL',
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'NO_PROXY',
];

export function commandEnvironment(extra: Record<string, string> = {}): Record<string, string> {
  const passed = PASSED_VARIABLES.flatMap((name) => {
    const value = process.env[name];
    return value === undefined ? [] : [[name, value] as const];
  });
  return { ...Object.fromEntries(passed), ...extra };
}
