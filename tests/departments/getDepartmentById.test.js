// biome-ignore lint/correctness/noUndeclaredDependencies: @jest/globals is exported by the jest package.
import { afterEach, beforeAll, describe, expect, jest } from '@jest/globals';
import Ajv from 'ajv';
import express from 'express';
import { departmentSchema } from '../../schemas/department.schema.js';
import cache from '../../src/utils/cache.js';
import { createApiRequest } from '../apiRequest.js';

const getDepartmentById = jest.fn();
jest.unstable_mockModule('../../src/database.js', () => ({
  default: {
    getDepartmentById
  }
}));

const departmentRouter = (await import('../../src/routes/departmentRoutes.js')).default;

const app = express();
app.use('/api', departmentRouter);

const ajv = new Ajv({ allErrors: true, strict: true });
const validDepartment = 'lns';
const apiUrl = ({ departmentId = validDepartment } = {}) => `/api/departments/${departmentId}`;

const department = {
  id: 'lns',
  name: 'ЛНС',
  maxDuties: 7
};
const callApi = createApiRequest(app, {
  method: 'get',
  url: apiUrl()
});

describe(`GET ${apiUrl()}`, () => {
  beforeAll(() => {
    getDepartmentById.mockResolvedValue(department);
  });

  afterEach(() => {
    cache.flushAll();
  });

  describe('Validation, Authentication, Authorization', () => {
    it('should respond with status code 400 if invalid department is provided', async () => {
      const res = await callApi({ url: apiUrl({ departmentId: 'invalid-department' }) });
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
      expect(res.header['content-type']).toEqual(expect.stringContaining('json'));
    });

    it('should return payload matching departmentSchema', async () => {
      const validSchema = ajv.compile(departmentSchema);
      const res = await callApi();

      const valid = validSchema(res.body);
      if (!valid) {
        console.error(validSchema.errors);
      }

      expect(valid).toBe(true);
    });
  });

  describe('Business Logic', () => {
    it('should call `getDepartmentById` once with correct arguments', async () => {
      await callApi();

      expect(getDepartmentById).toHaveBeenCalledTimes(1);
      expect(getDepartmentById).toHaveBeenCalledWith('lns');
    });

    it('should pull from cache on second call, skipping database', async () => {
      await callApi();
      await callApi();

      expect(getDepartmentById).toHaveBeenCalledTimes(1);
      expect(getDepartmentById).toHaveBeenCalledWith('lns');
    });
  });
});
