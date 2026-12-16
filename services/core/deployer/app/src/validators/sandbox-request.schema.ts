import { z } from 'zod';

import { SLUG_LENGTH } from '@/constants/sandbox.constants';
import { dataSetNameSchema } from '@/validators/data-set.schema';

const id = z.uuid('id must be a UUID');
const userId = z.string('A user id is required').min(1, 'A user id is required').max(255, 'The user id is too long');
const branch = z
  .string('branch must be text')
  .min(1, 'branch must not be empty')
  .max(255, 'branch is too long')
  .refine((name) => !name.startsWith('-'), 'branch must not start with a hyphen');
const isPublic = z.boolean('is_public must be true or false');

export const viewerSchema = z.object({ viewer_id: userId });

export const sandboxSchema = z.object({ id, viewer_id: userId });

export const createSandboxSchema = z.object({
  owner: z.object({
    id: userId,
    name: z.string('The owner needs a name').min(1, 'The owner needs a name').max(255, "The owner's name is too long"),
  }),
  branch: branch.optional(),
  is_public: isPublic.default(false),
  data_set: dataSetNameSchema.nullable().default(null),
});

export const deploySandboxSchema = sandboxSchema.extend({
  branch: branch.optional(),
  data_set: dataSetNameSchema.nullable().optional(),
});

export const updateSandboxSchema = sandboxSchema.extend({ is_public: isPublic });

export const destroyUserSandboxesSchema = z.object({ owner_id: userId });

export const getDeploymentLogSchema = sandboxSchema.extend({
  after: z
    .number('after must be a number')
    .int('after must be a whole number')
    .min(0, 'after must be 0 or more')
    .optional(),
});

export const checkAccessSchema = z.object({
  slug: z.string('slug is required').length(SLUG_LENGTH, 'slug is not valid'),
  viewer_id: userId,
});
