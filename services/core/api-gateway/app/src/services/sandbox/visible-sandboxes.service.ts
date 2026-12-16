import { Sandbox } from '@/interfaces/sandbox.interface';

// The sandboxes this gateway has shown to others. When one becomes private, only then are others told it is gone, so a
// sandbox that was always private is never named to them.
class VisibleSandboxesService {
  private readonly ids = new Set<string>();

  note(...sandboxes: Sandbox[]): void {
    for (const sandbox of sandboxes) {
      if (sandbox.is_public) {
        this.ids.add(sandbox.id);
      }
    }
  }

  // Answers whether others had been shown it.
  withdraw(id: string): boolean {
    return this.ids.delete(id);
  }
}

export default new VisibleSandboxesService();
