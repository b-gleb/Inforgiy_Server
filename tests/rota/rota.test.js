// biome-ignore lint/correctness/noUndeclaredDependencies: @jest/globals is exported by the jest package.
import { beforeAll, describe, expect, jest } from '@jest/globals';
import Ajv from 'ajv';
import { rotaSchema } from '../../schemas/rota.schema.js';
import { createApiRequest } from '../apiRequest.js';

const makeApp = (await import('../../src/app.js')).default;
const getRota = jest.fn();

const app = makeApp({
  getRota
});

const validDepartment = 'lns';
const date = '2026-01-01';

const apiUrl = ({ departmentId = validDepartment, requestedDate = date } = {}) =>
  `/api/departments/${departmentId}/rota/${requestedDate}`;

const ajv = new Ajv({ allErrors: true, strict: true });
const callApi = createApiRequest(app, {
  method: 'get',
  url: apiUrl()
});

describe(`GET ${apiUrl}`, () => {
  beforeAll(() => {
    getRota.mockResolvedValue({});
  });

  describe('Validation, Authentication, Authorization', () => {
    it('should respond with status code 400 for invalid departmentId', async () => {
      const res = await callApi({ url: apiUrl({ departmentId: 'invalid-department' }) });
      expect(res.statusCode).toBe(400);
    });

    it('should respond with status code 400 for invalid date', async () => {
      const res = await callApi({ url: apiUrl({ requestedDate: 'invalid-date' }) });
      expect(res.statusCode).toBe(400);
    });

    it('should respond with status code 400 if date range query parameters are missing', async () => {
      const res = await callApi({ url: `/api/departments/${validDepartment}/rota` });
      expect(res.statusCode).toBe(400);
    });

    it('should respond with a status code of 404 if date is not found', async () => {
      getRota.mockResolvedValueOnce(null);
      const res = await callApi({ url: apiUrl({ requestedDate: '1990-01-01' }) });
      expect(res.statusCode).toBe(404);
    });

    it('should respond with a status code of 500 if DB call fails', async () => {
      // suppress console.error output
      const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      getRota.mockRejectedValueOnce(new Error('DB exception occured'));
      const res = await callApi();

      expect(res.status).toBe(500);
      expect(res.body).toEqual({
        error: 'Internal server error'
      });

      errorSpy.mockRestore();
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
      const validSchema = ajv.compile(rotaSchema);

      const res = await callApi();

      const valid = validSchema(res.body);
      if (!valid) {
        console.error(validSchema.errors);
      }

      expect(valid).toBe(true);
    });
  });

  describe('Business Logic', () => {
    it('should query the database for day rota', async () => {
      await callApi();
      expect(getRota).toHaveBeenCalledTimes(1);
      expect(getRota).toHaveBeenCalledWith(validDepartment, new Date(date));
    });
  });
});
