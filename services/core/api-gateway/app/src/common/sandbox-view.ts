import { Sandbox, SandboxView } from '@/interfaces/sandbox.interface';

export function toSandboxView(sandbox: Sandbox, viewerId: string): SandboxView {
  return { ...sandbox, is_owner: sandbox.owner.id === viewerId };
}
