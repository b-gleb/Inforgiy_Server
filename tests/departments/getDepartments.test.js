// biome-ignore lint/correctness/noUndeclaredDependencies: @jest/globals is exported by the jest package.
import { afterEach, beforeAll, describe, expect, jest } from '@jest/globals';
import Ajv from 'ajv';
import express from 'express';
import { departmentSchema } from '../../schemas/department.schema.js';
import cache from '../../src/utils/cache.js';
import { createApiRequest } from '../apiRequest.js';

const getDepartments = jest.fn();
jest.unstable_mockModule('../../src/database.js', () => ({
  default: {
    getDepartments
  }
}));

const departmentRouter = (await import('../../src/routes/departmentRoutes.js')).default;

const app = express();
app.use('/api', departmentRouter);

const ajv = new Ajv({ allErrors: true, strict: true });
const apiUrl = () => '/api/departments';

const departmentArray = [
  { id: 'lns', name: 'ЛНС', maxDuties: 7 },
  { id: 'di', name: 'ДИ', maxDuties: 3 }
];
const callApi = createApiRequest(app, {
  method: 'get',
  url: apiUrl()
});

describe(`GET ${apiUrl()}`, () => {
  beforeAll(() => {
    getDepartments.mockResolvedValue(departmentArray);
  });

  afterEach(() => {
    cache.flushAll();
  });

  describe('Response Validation', () => {
    it('should respond with status code 200', async () => {
      const res = await callApi();
      expect(res.statusCode).toBe(200);
    });

    it('should specify json in the content type header', async () => {
      const res = await callApi();
      expect(res.header['content-type']).toEqual(expect.stringContaining('json'));
    });

    it('should return payload matching an array of departmentSchema', async () => {
      const validSchema = ajv.compile({
        type: 'array',
        items: departmentSchema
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
    it('should call `getDepartments` once', async () => {
      await callApi();
      expect(getDepartments).toHaveBeenCalledTimes(1);
    });

    it('should pull from cache on second call, skipping database', async () => {
      await callApi();
      await callApi();

      expect(getDepartments).toHaveBeenCalledTimes(1);
    });

    it('should write all departments individually to cache', async () => {
      await callApi();

      expect(cache.get('get.department.lns')).toEqual(departmentArray[0]);
      expect(cache.get('get.department.di')).toEqual(departmentArray[1]);
    });
  });
});
