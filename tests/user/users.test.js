// biome-ignore lint/correctness/noUndeclaredDependencies: @jest/globals is exported by the jest package.
import { afterEach, beforeAll, describe, expect, jest } from '@jest/globals';
import Ajv from 'ajv';
import request from 'supertest';
import { departmentMember } from '../../schemas/departmentMember.schema.js';
import cache from '../../src/utils/cache.js';
import { generateAdmin, generateUser } from '../generators.js';

jest.unstable_mockModule('../../src/utils/jwt.js', () => ({
  signToken: jest.fn(),
  verifyToken: jest.fn()
}));
const { verifyToken } = await import('../../src/utils/jwt.js');

const makeApp = (await import('../../src/app.js')).default;
const getBranchUsers = jest.fn();

const app = makeApp({
  getBranchUsers
});

const ajv = new Ajv({ allErrors: true, strict: true });

const validDepartment = 'lns';
const invalidDepartment = 'invalid-department';
const apiUrl = (departmentId = validDepartment) => `/api/departments/${departmentId}/users`;

const callerId = 1230;
const mockUser = { id: callerId, username: 'test_user' };
const authToken = 'Bearer valid-token';

describe(`POST ${apiUrl()}`, () => {
  beforeAll(() => {
    verifyToken.mockReturnValue(mockUser);
    getBranchUsers.mockResolvedValue([
      generateUser(validDepartment, 4567),
      generateAdmin(validDepartment, callerId)
    ]);
  });

  afterEach(() => {
    cache.flushAll();
  });

  describe('Validation, Authentication, Authorization', () => {
    it('should respond with status code 400 if invalid department is provided', async () => {
      const res = await request(app).get(apiUrl(invalidDepartment)).set('Authorization', authToken);
      expect(res.statusCode).toBe(400);
    });

    it('should respond with status code 401 if no Authorization header is provided', async () => {
      const res = await request(app).get(apiUrl());
      expect(res.statusCode).toBe(401);
    });

    it('should respond with status code 401 if token is invalid or expired', async () => {
      verifyToken.mockReturnValueOnce(null);
      const res = await request(app).get(apiUrl()).set('Authorization', authToken);
      expect(res.statusCode).toBe(401);
    });

    it('should respond with a status code of 500 if DB call fails', async () => {
      // suppress console.error output
      const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      getBranchUsers.mockRejectedValueOnce(new Error('DB exception occured'));
      const res = await request(app).get(apiUrl()).set('Authorization', authToken);

      expect(res.status).toBe(500);
      expect(res.body).toEqual({
        error: 'Internal server error'
      });

      errorSpy.mockRestore();
    });
  });

  describe('Response Validation', () => {
    it('should respond with status code 200', async () => {
      const res = await request(app).get(apiUrl()).set('Authorization', authToken);
      expect(res.statusCode).toBe(200);
    });

    it('should specify json in the content type header', async () => {
      const res = await request(app).get(apiUrl()).set('Authorization', authToken);
      expect(res.headers['content-type']).toEqual(expect.stringContaining('json'));
    });

    it('should return payload matching an array of departmentMember', async () => {
      const validSchema = ajv.compile({
        type: 'array',
        items: departmentMember
      });

      const res = await request(app).get(apiUrl()).set('Authorization', authToken);

      const valid = validSchema(res.body);
      if (!valid) {
        console.error(validSchema.errors);
      }

      expect(valid).toBe(true);
    });
  });

  describe('Business Logic', () => {
    it('should call getBranchUsers() once', async () => {
      await request(app).get(apiUrl()).set('Authorization', authToken);
      expect(getBranchUsers).toHaveBeenCalledTimes(1);
      expect(getBranchUsers).toHaveBeenCalledWith(validDepartment);
    });

    it('should not call getBranchUsers() twice and pull from cache', async () => {
      await request(app).get(apiUrl()).set('Authorization', authToken);
      await request(app).get(apiUrl()).set('Authorization', authToken);

      expect(getBranchUsers).toHaveBeenCalledTimes(1);
      expect(getBranchUsers).toHaveBeenCalledWith(validDepartment);
    });

    it('should fall back to the username and null color when role values are null', async () => {
      getBranchUsers.mockResolvedValueOnce([
        {
          telegram_id: 4567,
          telegram: '@username_4567',
          roles: {
            [`rota_${validDepartment}`]: {
              nick: null,
              c: null
            }
          }
        }
      ]);

      const res = await request(app).get(apiUrl()).set('Authorization', authToken);

      expect(res.body).toEqual([
        {
          id: 4567,
          username: '@username_4567',
          nick: '@username_4567',
          color: null
        }
      ]);
    });
  });
});
