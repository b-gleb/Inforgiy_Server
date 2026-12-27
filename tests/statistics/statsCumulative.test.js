// biome-ignore lint/correctness/noUndeclaredDependencies: @jest/globals is exported by the jest package.
import { beforeAll, describe, expect, jest } from '@jest/globals';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import express from 'express';
import { dateRangeSchema } from '../../schemas/dateRange.schema.js';
import { dateStatisticValueSchema } from '../../schemas/dateStatistic.schema.js';
import { createApiRequest } from '../apiRequest.js';
import { generateCumulativeStats } from '../generators.js';

const getCumulativeStats = jest.fn();

jest.unstable_mockModule('../../src/database.js', () => ({
  default: {
    getCumulativeStats
  }
}));

const statRouter = (await import('../../src/routes/statRoutes.js')).default;

const app = express();
app.use(express.json());
app.use('/api', statRouter);

const ajv = new Ajv({ allErrors: true, strict: true });
addFormats(ajv);

const validDepartment = 'lns';
const apiUrl = (departmentId = validDepartment) =>
  `/api/departments/${departmentId}/statistics/cumulative`;

const userId = 1230;
const dateRanges = [
  ['2025-01-01', '2025-01-31'],
  ['2025-02-01', '2025-02-28']
];
const validBody = { userId, dateRanges };

const callApi = createApiRequest(app, {
  method: 'post',
  url: apiUrl(),
  body: validBody
});

const variableLengthBodyOptions = [
  { ...validBody, dateRanges: [['2025-01-01', '2025-01-31']] },
  {
    ...validBody,
    dateRanges: [
      ['2025-01-01', '2025-01-31'],
      ['2025-02-01', '2025-02-28']
    ]
  },
  {
    ...validBody,
    dateRanges: [
      ['2025-01-01', '2025-01-31'],
      ['2025-02-01', '2025-02-28'],
      ['2025-03-01', '2025-03-31']
    ]
  }
];

describe(`POST ${apiUrl()}`, () => {
  beforeAll(() => {
    getCumulativeStats.mockResolvedValue(generateCumulativeStats(dateRanges));
  });

  describe('Validation, Authentication, Authorization', () => {
    // biome-ignore format: keep each `it` block separate
    it.each([
      { userId},
      { dateRanges },
      {},
      null,
      undefined
    ])('should respond with status code 400 if any of the parameters are missing', async body => {
      const res = await callApi({ body });
      expect(res.statusCode).toBe(400);
    });

    it('should respond with status code 400 if dateRanges is a valid date range (not array of date ranges)', async () => {
      const res = await callApi({
        body: { ...validBody, dateRanges: ['2025-01-01', '2025-01-31'] }
      });
      expect(res.statusCode).toBe(400);
    });

    it('should respond with status code 400 if invalid department is provided in params', async () => {
      const res = await callApi({ url: apiUrl('invalid-department') });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('Response Validation', () => {
    it('should return status code 200', async () => {
      const res = await callApi();
      expect(res.statusCode).toBe(200);
    });

    it('should specify json in the content type header', async () => {
      const res = await callApi();
      expect(res.headers['content-type']).toEqual(expect.stringContaining('json'));
    });

    it('should return payload matching the documented schema', async () => {
      const validSchema = ajv.compile({
        type: 'array',
        items: {
          type: 'object',
          required: ['userId', 'dateRange', 'data'],
          additionalProperties: false,
          properties: {
            userId: {
              type: 'integer',
              description: 'Unique identifier on Telegram',
              minimum: 0,
              examples: [1234567890]
            },
            dateRange: dateRangeSchema,
            data: {
              type: 'array',
              items: dateStatisticValueSchema
            }
          }
        }
      });

      const res = await callApi();

      const valid = validSchema(res.body);
      if (!valid) {
        console.error(validSchema.errors);
      }

      expect(valid).toBe(true);
    });
  });

  describe('Business Logic', () => {
    it.each(variableLengthBodyOptions)('should call getcumulativeStats() once', async body => {
      await callApi({ body });

      const expectedDateRanges = body.dateRanges.map(([start, end]) => [
        new Date(start),
        new Date(end)
      ]);

      expect(getCumulativeStats).toHaveBeenCalledTimes(1);
      expect(getCumulativeStats).toHaveBeenCalledWith(
        validDepartment,
        body.userId,
        expectedDateRanges
      );
    });
  });
});
