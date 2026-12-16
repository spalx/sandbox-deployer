export interface DockerServerInfo {
  cpus: number;
  memory_bytes: number;
  runtimes: string[];
}

export interface ExecOptions {
  label: string;
  input?: string;
  workdir?: string;
  env?: Record<string, string>;
  signal?: AbortSignal;
  // null for a command whose length only the deployment's own time limit bounds.
  timeoutMs?: number | null;
  onOutput?: (chunk: Buffer) => void;
}

export interface DataSetMount {
  name: string;
  directory: string;
}

export interface SandboxContainer {
  name: string;
  sandboxId: string;
  image: string;
  runtime: string;
  privileged: boolean;
  cpus: number;
  memoryMb: number;
  recipeDir: string;
  dataSets: DataSetMount[];
}
