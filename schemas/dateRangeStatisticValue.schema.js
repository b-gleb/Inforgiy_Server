import { dateRangeSchema } from './dateRange.schema.js';

export const dateRangeStatisticValueSchema = {
  type: 'object',
  description: 'Statistic information for the corresponding date range',
  properties: {
    dateRange: dateRangeSchema,
    count: {
      type: 'integer',
      description: 'Statistic value',
      examples: [9]
    }
  },
  additionalProperties: false,
  required: ['dateRange', 'count']
};
