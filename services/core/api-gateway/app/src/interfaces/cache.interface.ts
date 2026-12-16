export interface CachedAnswer<T> {
  answer: Promise<T>;
  // Missing until the answer arrives.
  value?: T;
  expiresAt: number;
}
