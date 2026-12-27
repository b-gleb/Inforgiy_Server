// biome-ignore lint/correctness/noUndeclaredDependencies: @jest/globals is exported by the jest package.
import { beforeAll, describe, expect, jest } from '@jest/globals';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import express from 'express';
import { dateRangeStatisticValueSchema } from '../../schemas/dateStatistic.schema.js';
import { departmentMember } from '../../schemas/departmentMember.schema.js';
import { createApiRequest } from '../apiRequest.js';
import { generateDateRangeStats, generateUser } from '../generators.js';

const getUser = jest.fn();
const getDateRangeStats = jest.fn();

jest.unstable_mockModule('../../src/database.js', () => ({
  default: {
    getUser,
    getDateRangeStats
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
  `/api/departments/${departmentId}/statistics/time-series`;

const userIds = [1230, 4560];
const dateRanges = [
  ['2025-01-01', '2025-01-31'],
  ['2025-02-01', '2025-02-28']
];
const validBody = { userIds, dateRanges };

const callApi = createApiRequest(app, {
  method: 'post',
  url: apiUrl(),
  body: validBody
});

const variableLengthBodyOptions = [
  { userIds, dateRanges: [['2025-01-01', '2025-01-31']] },
  {
    userIds,
    dateRanges: [
      ['2025-01-01', '2025-01-31'],
      ['2025-02-01', '2025-02-28']
    ]
  },
  {
    userIds,
    dateRanges: [
      ['2025-01-01', '2025-01-31'],
      ['2025-02-01', '2025-02-28'],
      ['2025-03-01', '2025-03-31']
    ]
  }
];

describe(`POST ${apiUrl()}`, () => {
  beforeAll(() => {
    getUser.mockResolvedValue(generateUser(validDepartment, 1230));
    getDateRangeStats.mockResolvedValue(generateDateRangeStats(userIds));
  });

  describe('Validation, Authentication, Authorization', () => {
    // biome-ignore format: keep each `it` block separate
    it.each([
      { userIds },
      { dateRanges },
      {},
      null,
      undefined
    ])('should respond with status code 400 for incomplete body: %j', async body => {
      const res = await callApi({ body });
      expect(res.statusCode).toBe(400);
    });

    it('should respond with status code 400 if invalid department is provided in params', async () => {
      const res = await callApi({ url: apiUrl('invalid-department') });
      expect(res.statusCode).toBe(400);
    });

    it('should respond with status code 400 if userIds is a valid id (not array of ids)', async () => {
      const res = await callApi({ body: { userIds: 1230, dateRanges } });

      expect(res.statusCode).toBe(400);
    });

    it('should respond with status code 400 if dateRanges is a valid date range (not array of date ranges)', async () => {
      const res = await callApi({
        body: { userIds, dateRanges: ['2025-01-01', '2025-01-31'] }
      });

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

    it('should return status code 404 when requested user does not exist', async () => {
      getUser.mockResolvedValueOnce(null);
      getDateRangeStats.mockResolvedValueOnce([]);

      const res = await callApi({ body: { userIds: [1], dateRanges } });
      expect(res.statusCode).toBe(404);
    });

    it('should return paylod matching the documented schema', async () => {
      const validSchema = ajv.compile({
        type: 'array',
        items: {
          type: 'object',
          required: ['user', 'data'],
          additionalProperties: false,
          properties: {
            user: departmentMember,
            data: {
              type: 'array',
              items: dateRangeStatisticValueSchema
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
    it.each(variableLengthBodyOptions)(
      'should call function `getDateRangeStats` the same number of times as length of "dateRanges"',
      async body => {
        await callApi({ body });

        expect(getDateRangeStats).toHaveBeenCalledTimes(body.dateRanges.length);
        expect(getDateRangeStats.mock.calls[0][0]).toBe(validDepartment);
        expect(getDateRangeStats.mock.calls[0][1]).toStrictEqual(userIds);
      }
    );
  });
});
