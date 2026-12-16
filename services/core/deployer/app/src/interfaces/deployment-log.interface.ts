export interface LogSource {
  deploymentId: string;
  sandboxId: string;
  secrets: string[];
}

export interface StoredPart {
  sequence: number;
  length: number;
}
