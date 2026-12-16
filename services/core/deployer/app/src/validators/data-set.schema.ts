import { z } from 'zod';

import { DATA_SET_NAME, MAX_DATA_SETS } from '@/constants/data-set.constants';

export const dataSetNameSchema = z
  .string('The name of a data set must be text')
  .regex(DATA_SET_NAME, 'The name of a data set must be 1 to 50 lowercase letters, digits and hyphens');

export const dataSetNamesSchema = z
  .array(dataSetNameSchema, 'data_sets must be a list of names')
  .max(MAX_DATA_SETS, `data_sets must not have more than ${MAX_DATA_SETS} names`)
  .refine((names) => new Set(names).size === names.length, 'data_sets must not have a name twice');

export const dataSetAboutSchema = z.object({
  title: z.string('title must be text').trim().min(1, 'title must not be empty'),
  description: z.string('description must be text').trim().min(1, 'description must not be empty'),
  requires: z.array(dataSetNameSchema, 'requires must be a list of names').default([]),
});
