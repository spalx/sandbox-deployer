import type { ILogPart } from '@/types/sandbox';

// Returns the same array when every part is already there, so nothing is drawn again.
export function mergeParts(current: ILogPart[], incoming: ILogPart[]): ILogPart[] {
  const known = new Set(current.map(({ sequence }) => sequence));
  const added = incoming.filter(({ sequence }) => !known.has(sequence) && known.add(sequence));
  if (!added.length) return current;

  return [...current, ...added].sort((a, b) => a.sequence - b.sequence);
}
