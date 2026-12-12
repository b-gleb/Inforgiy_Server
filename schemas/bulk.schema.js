const startDate = {
  type: 'string',
  format: 'date',
  description: 'Start date (inclusive) for the bulk operation',
  examples: ['2025-01-01']
};
const endDate = {
  type: 'string',
  format: 'date',
  description: 'End date (inclusive) for the bulk operation',
  examples: ['2025-01-31']
};
const timeRanges = {
  type: 'array',
  description:
    'An array of timeRange elements indicating which slots the operation is to be performed on',
  items: {
    type: 'string',
    description: 'Time range string indicating which time range the operation is performed on',
    examples: ['00:00-01:00']
  }
};
const daysOfWeek = {
  type: 'array',
  description:
    'An array of intigers indicating days of the week in the time range for the bulk operation. Monday = 0, Sunday = 6',
  items: {
    type: 'integer',
    examples: [2]
  }
};
const userId = {
  type: 'integer',
  format: 'int64',
  description: 'Unique identifier of the user on Telegram',
  examples: [123456789]
};

export const bulkAssignRequest = {
  type: 'object',
  required: ['startDate', 'endDate', 'timeRanges', 'daysOfWeek', 'userId'],
  additionalProperties: false,
  properties: {
    startDate,
    endDate,
    timeRanges,
    daysOfWeek,
    userId,
    allowOccupiedSlots: {
      type: 'boolean',
      description:
        'If true, allows users to be assigned to rota slots even if they are already taken. If false, the operation only fills unassigned slots.',
      default: true
    }
  }
};

export const bulkUnassignRequest = {
  type: 'object',
  required: ['startDate', 'endDate', 'timeRanges', 'daysOfWeek', 'userId'],
  additionalProperties: false,
  properties: {
    startDate,
    endDate,
    timeRanges,
    daysOfWeek,
    userId
  }
};

export const bulkResponse = {
  type: 'object',
  required: ['modifiedCount'],
  additionalProperties: false,
  properties: {
    modifiedCount: {
      type: 'integer',
      description: 'The number of entities affected by the bulk operation',
      minimum: 0,
      examples: [4]
    }
  }
};
