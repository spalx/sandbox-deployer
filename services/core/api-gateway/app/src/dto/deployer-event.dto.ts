import { z } from 'zod';

export const SandboxSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  url: z.string().min(1),
  owner: z.object({ id: z.string().min(1), name: z.string() }),
  branch: z.string(),
  commit: z.string().nullable(),
  is_public: z.boolean(),
  data_set: z.string().nullable(),
  status: z.enum(['queued', 'deploying', 'running', 'failed', 'destroying']),
  status_reason: z.string().nullable(),
  notes: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const CapacitySchema = z.object({
  total: z.number(),
  used: z.number(),
  free: z.number(),
  maximum: z.number(),
  limited_by: z.enum(['maximum', 'cpu', 'memory', 'disk']),
  per_sandbox: z.object({ cpus: z.number(), memory_mb: z.number(), disk_gb: z.number() }),
});

export const DidChangeSandboxSchema = z.object({ sandbox: SandboxSchema });

export const DidRemoveSandboxSchema = z.object({
  id: z.string().min(1),
  owner_id: z.string().min(1),
  is_public: z.boolean(),
});

export const DidAppendLogSchema = z.object({
  sandbox_id: z.string().min(1),
  owner_id: z.string().min(1),
  is_public: z.boolean(),
  deployment_id: z.string().min(1),
  sequence: z.number(),
  text: z.string(),
});
