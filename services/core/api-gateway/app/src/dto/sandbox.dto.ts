import { z } from 'zod';

// A leading hyphen would read as an option on a command line.
const BranchSchema = z
  .string('The branch must be text')
  .max(255, 'The branch name is too long')
  .regex(/^(?!-)[^\s\p{Cc}]+$/u, 'The branch name is not valid');

const DataSetsSchema = z
  .array(z.string('A data set must be text').regex(/^[a-z0-9-]{1,50}$/, 'The data set name is not valid'))
  .max(50, 'Too many data sets');

const VisibilitySchema = z.boolean('is_public must be true or false');

export const SandboxIdSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9-]{1,64}$/, 'The sandbox id is not valid'),
});

export const CreateSandboxSchema = z.object({
  branch: BranchSchema.optional(),
  is_public: VisibilitySchema.default(false),
  data_sets: DataSetsSchema.optional(),
});

export const DeploySandboxSchema = z.object({
  branch: BranchSchema.optional(),
  data_sets: DataSetsSchema.optional(),
});

export const UpdateSandboxSchema = z.object({ is_public: VisibilitySchema });

export const DeploymentLogQuerySchema = z.object({
  after: z.coerce.number('after must be a number').int('after must be a whole number').min(0).optional(),
});

export type CreateSandboxDTO = z.infer<typeof CreateSandboxSchema>;

export type DeploySandboxDTO = z.infer<typeof DeploySandboxSchema>;
