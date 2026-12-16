import { buildSandbox } from '../../../test/support/factories';
import visibleSandboxesService from './visible-sandboxes.service';

describe('VisibleSandboxesService', () => {
  it('should know once that a visible sandbox was shown, and never of a private one', () => {
    visibleSandboxesService.note(buildSandbox({ id: 'shown', is_public: true }), buildSandbox({ id: 'hidden' }));

    expect(visibleSandboxesService.withdraw('shown')).toBe(true);
    expect(visibleSandboxesService.withdraw('shown')).toBe(false);
    expect(visibleSandboxesService.withdraw('hidden')).toBe(false);
  });
});
