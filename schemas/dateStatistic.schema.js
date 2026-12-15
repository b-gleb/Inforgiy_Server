import { dateRangeSchema } from './dateRange.schema.js';

const count = {
  type: 'integer',
  description: 'Statistic value',
  examples: [9]
};

export const dateStatisticValueSchema = {
  type: 'object',
  description: 'Statistic information for the corresponding date',
  required: ['date', 'count'],
  additionalProperties: false,
  properties: {
    date: {
      type: 'string',
      format: 'date-time',
      examples: ['2025-01-01']
    },
    count
  }
};

export const dateRangeStatisticValueSchema = {
  type: 'object',
  description: 'Statistic information for the corresponding date range',
  required: ['dateRange', 'count'],
  additionalProperties: false,
  properties: {
    dateRange: dateRangeSchema,
    count
  }
};
