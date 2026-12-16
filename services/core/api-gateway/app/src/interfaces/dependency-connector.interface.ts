export interface DependencyClientState {
  whenConnected: Promise<void>;
  markConnected: () => void;
  retry: NodeJS.Timeout | null;
}
