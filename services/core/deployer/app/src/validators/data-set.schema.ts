import { z } from 'zod';

import { DATA_SET_NAME } from '@/constants/data-set.constants';

export const dataSetNameSchema = z
  .string('data_set must be text')
  .regex(DATA_SET_NAME, 'data_set must be 1 to 50 lowercase letters, digits and hyphens');

export const dataSetAboutSchema = z.object({
  title: z.string('title must be text').trim().min(1, 'title must not be empty'),
  description: z.string('description must be text').trim().min(1, 'description must not be empty'),
});
