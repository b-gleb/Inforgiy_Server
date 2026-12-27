// biome-ignore lint/correctness/noUndeclaredDependencies: @jest/globals is exported by the jest package.
import { beforeAll, describe, expect, jest } from '@jest/globals';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import express from 'express';
import { userDutiesSchema } from '../../schemas/userDuties.schema.js';
import { createApiRequest } from '../apiRequest.js';
import { rotaDBEntry } from './mocks.js';

const getUserDuties = jest.fn();
jest.unstable_mockModule('../../src/database.js', () => ({
  default: {
    getUserDuties
  }
}));
const rotaRouter = (await import('../../src/routes/rotaRoutes.js')).default;
const app = express();
app.use(express.json());
app.use('/api', rotaRouter);

const validDepartment = 'lns';
const validUserId = 1813610409;
const startDate = '2025-01-01';
const endDate = '2025-01-08';
const validQuery = { startDate, endDate };
const apiUrl = ({
  departmentId = validDepartment,
  userId = validUserId,
  query = validQuery
} = {}) => {
  const queryString = new URLSearchParams(query).toString();
  return `/api/departments/${departmentId}/users/${userId}/rota${
    queryString ? `?${queryString}` : ''
  }`;
};

const ajv = new Ajv({ allErrors: true, strict: true });
addFormats(ajv);

const callApi = createApiRequest(app, {
  method: 'get',
  url: apiUrl()
});

describe(`GET ${apiUrl()}`, () => {
  beforeAll(() => {
    getUserDuties.mockResolvedValue([rotaDBEntry]);
  });

  describe('Validation, Authentication, Authorization', () => {
    it('should respond with status code 400 for invalid departmentId', async () => {
      const res = await callApi({ url: apiUrl({ departmentId: 'invalid-department' }) });
      expect(res.statusCode).toBe(400);
    });

    it('should respond with status code 400 for invalid userId', async () => {
      const res = await callApi({ url: apiUrl({ userId: 'invalid-user-id' }) });
      expect(res.statusCode).toBe(400);
    });

    it.each([{ query: { endDate } }, { query: { startDate } }, { query: {} }])(
      'should respond with status code 400 for missing date parameters: %j',
      async params => {
        const res = await callApi({ url: apiUrl(params) });
        expect(res.statusCode).toBe(400);
      }
    );

    it.each([
      { startDate: 'invalid-date', endDate },
      { startDate, endDate: 'invalid-date' }
    ])('should respond with status code 400 for invalid dates: %j', async query => {
      const res = await callApi({ url: apiUrl({ query }) });
      expect(res.statusCode).toBe(400);
    });

    it('should respond with status code 400 when startDate is later than endDate', async () => {
      const res = await callApi({
        url: apiUrl({ query: { startDate: endDate, endDate: startDate } })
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

    it('should return a payload matching the userDuties schema', async () => {
      const validSchema = ajv.compile(userDutiesSchema);
      const res = await callApi();
      const valid = validSchema(res.body);
      if (!valid) {
        console.error(validSchema.errors);
      }
      expect(valid).toBe(true);
    });

    it('should return an empty array when no duties are found', async () => {
      getUserDuties.mockResolvedValueOnce([]);
      const res = await callApi();
      expect(res.body).toEqual([]);
    });
  });

  describe('Business Logic', () => {
    it('should query the database with the department, user, and date range', async () => {
      await callApi();

      expect(getUserDuties).toHaveBeenCalledTimes(1);
      expect(getUserDuties).toHaveBeenCalledWith(
        validDepartment,
        validUserId,
        new Date(startDate),
        new Date(endDate)
      );
    });
  });
});
