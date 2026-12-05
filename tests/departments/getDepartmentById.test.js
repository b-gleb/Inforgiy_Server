// biome-ignore lint/correctness/noUndeclaredDependencies: @jest/globals is exported by the jest package.
import { afterEach, beforeAll, describe, expect, jest } from '@jest/globals';
import Ajv from 'ajv';
import request from 'supertest';
import { departmentSchema } from '../../schemas/department.schema.js';
import cache from '../../src/utils/cache.js';

const makeApp = (await import('../../src/app.js')).default;
const getDepartmentById = jest.fn();

const app = makeApp({
  getDepartmentById
});

const ajv = new Ajv({ allErrors: true, strict: true });

const validDepartment = 'lns';
const invalidDepartment = 'invalid-department';
const apiUrl = (departmentId = validDepartment) => `/api/departments/${departmentId}`;

const department = {
  id: 'lns',
  name: 'ЛНС',
  maxDuties: 7
};

describe(`GET ${apiUrl()}`, () => {
  beforeAll(() => {
    getDepartmentById.mockResolvedValue(department);
  });

  afterEach(() => {
    jest.clearAllMocks();
    cache.flushAll();
  });

  describe('Response Validation', () => {
    it('should respond with status code 200', async () => {
      const res = await request(app).get(apiUrl());
      expect(res.statusCode).toBe(200);
    });

    it('should respond with status code 400 if invalid department is provided', async () => {
      getDepartmentById.mockResolvedValueOnce(null);
      const res = await request(app).get(apiUrl(invalidDepartment));
      expect(res.statusCode).toBe(400);
    });

    it('should specify json in the content type header', async () => {
      const res = await request(app).get(apiUrl());
      expect(res.header['content-type']).toEqual(expect.stringContaining('json'));
    });

    it('should return payload matching departmentSchema', async () => {
      const validSchema = ajv.compile(departmentSchema);
      const res = await request(app).get(apiUrl());

      const valid = validSchema(res.body);
      if (!valid) {
        console.error(validSchema.errors);
      }

      expect(valid).toBe(true);
    });
  });

  describe('Business Logic', () => {
    it('should call `getDepartmentById` once with correct arguments', async () => {
      await request(app).get(apiUrl());

      expect(getDepartmentById).toHaveBeenCalledTimes(1);
      expect(getDepartmentById).toHaveBeenCalledWith('lns');
    });

    it('should pull from cache on second call, skipping database', async () => {
      await request(app).get(apiUrl());
      await request(app).get(apiUrl());

      expect(getDepartmentById).toHaveBeenCalledTimes(1);
      expect(getDepartmentById).toHaveBeenCalledWith('lns');
    });
  });
});
