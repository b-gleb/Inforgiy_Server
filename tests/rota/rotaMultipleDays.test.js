// biome-ignore lint/correctness/noUndeclaredDependencies: @jest/globals is exported by the jest package.
import { beforeAll, describe, expect, jest } from '@jest/globals';
import Ajv from 'ajv';
import express from 'express';
import { rotaSchema } from '../../schemas/rota.schema.js';
import { createApiRequest } from '../apiRequest.js';

const getRotaMultiple = jest.fn();
jest.unstable_mockModule('../../src/database.js', () => ({
  default: {
    getRotaMultiple
  }
}));

const rotaRouter = (await import('../../src/routes/rotaRoutes.js')).default;
const app = express();
app.use(express.json());
app.use('/api', rotaRouter);

const validDepartment = 'lns';
const validQuery = {
  startDate: '2026-01-01',
  endDate: '2026-01-07'
};
const apiUrl = ({ departmentId = validDepartment, query = validQuery } = {}) => {
  const queryString = new URLSearchParams(query).toString();
  return `/api/departments/${departmentId}/rota${queryString ? `?${queryString}` : ''}`;
};

const ajv = new Ajv({ allErrors: true, strict: true });

const callApi = createApiRequest(app, {
  method: 'get',
  url: apiUrl()
});

describe(`GET ${apiUrl()}`, () => {
  beforeAll(() => {
    getRotaMultiple.mockResolvedValue([{ rota: [] }, { rota: [] }]);
  });

  describe('Validation, Authentication, Authorization', () => {
    it('should respond with status code 400 for invalid departmentId', async () => {
      const res = await callApi({ url: apiUrl({ departmentId: 'invalid-department' }) });
      expect(res.statusCode).toBe(400);
    });

    it.each([
      { query: { endDate: validQuery.endDate } },
      { query: { startDate: validQuery.startDate } },
      { query: {} }
    ])('should respond with status code 400 for missing query parameters: %j', async params => {
      const res = await callApi({ url: apiUrl(params) });
      expect(res.statusCode).toBe(400);
    });

    it.each([
      { startDate: 'invalid-date', endDate: validQuery.endDate },
      { startDate: validQuery.startDate, endDate: 'invalid-date' }
    ])('should respond with status code 400 for invalid dates: %j', async query => {
      const res = await callApi({ url: apiUrl({ query }) });
      expect(res.statusCode).toBe(400);
    });

    it('should respond with status code 400 when startDate is later than endDate', async () => {
      const res = await callApi({
        url: apiUrl({
          query: {
            startDate: validQuery.endDate,
            endDate: validQuery.startDate
          }
        })
      });
      expect(res.statusCode).toBe(400);
    });

    it('should allow a date range of exactly 31 days', async () => {
      const res = await callApi({
        url: apiUrl({
          query: {
            startDate: '2026-01-01',
            endDate: '2026-01-31'
          }
        })
      });
      expect(res.statusCode).toBe(200);
    });

    it('should respond with status code 400 when date range exceeds 31 days', async () => {
      const res = await callApi({
        url: apiUrl({
          query: {
            startDate: '2026-01-01',
            endDate: '2026-02-02'
          }
        })
      });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('Response Validation', () => {
    it('should respond with status code 200', async () => {
      const res = await callApi();
      expect(res.statusCode).toBe(200);
    });

    it('should specify json in the content type header', async () => {
      const res = await callApi();
      expect(res.headers['content-type']).toEqual(expect.stringContaining('json'));
    });

    it('should return payload matching an array of rotaSchema', async () => {
      const validSchema = ajv.compile({
        type: 'array',
        items: rotaSchema
      });

      const res = await callApi();
      const valid = validSchema(res.body);
      if (!valid) {
        console.error(validSchema.errors);
      }
      expect(valid).toBe(true);
    });

    it('should return an empty array when no rota entries exist', async () => {
      getRotaMultiple.mockResolvedValueOnce([]);
      const res = await callApi();

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual([]);
    });
  });

  describe('Business Logic', () => {
    it('should query the database with the department and inclusive date range', async () => {
      await callApi();

      expect(getRotaMultiple).toHaveBeenCalledTimes(1);
      expect(getRotaMultiple).toHaveBeenCalledWith(
        validDepartment,
        new Date(validQuery.startDate),
        new Date(validQuery.endDate)
      );
    });
  });
});
