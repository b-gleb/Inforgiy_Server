export const userDutiesSchema = {
  type: 'array',
  items: {
    type: 'object',
    required: ['date', 'hours'],
    additionalProperties: false,
    properties: {
      date: { type: 'string', format: 'date-time' },
      hours: {
        type: 'array',
        items: { type: 'integer', minimum: 0, maximum: 23 }
      }
    }
  }
};
