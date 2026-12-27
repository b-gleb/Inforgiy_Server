// biome-ignore lint/correctness/noUndeclaredDependencies: @jest/globals is exported by the jest package.
import { beforeAll, describe, expect, jest } from '@jest/globals';
import Ajv from 'ajv';
import express from 'express';
import { departmentMember } from '../../schemas/departmentMember.schema.js';
import { createApiRequest } from '../apiRequest.js';
import { generateUser } from '../generators.js';

jest.unstable_mockModule('../../src/utils/jwt.js', () => ({
  signToken: jest.fn(),
  verifyToken: jest.fn()
}));
const { verifyToken } = await import('../../src/utils/jwt.js');

const getDepartmentUser = jest.fn();

jest.unstable_mockModule('../../src/database.js', () => ({
  default: {
    getDepartmentUser
  }
}));

const userRouter = (await import('../../src/routes/userRoutes.js')).default;

const app = express();
app.use(express.json());
app.use('/api', userRouter);

const validDepartment = 'lns';
const validUserId = 4560;
const apiUrl = ({ departmentId = validDepartment, userId = validUserId } = {}) =>
  `/api/departments/${departmentId}/users/${userId}`;

const ajv = new Ajv({ allErrors: true, strict: true });
const callApi = createApiRequest(app, {
  method: 'get',
  url: apiUrl(),
  headers: { Authorization: 'Bearer valid-token' }
});

describe(`GET ${apiUrl()}`, () => {
  beforeAll(() => {
    getDepartmentUser.mockResolvedValue(generateUser(validDepartment, validUserId));
  });

  describe('Validation, Authentication, Authorization', () => {
    it('should respond with status code 400 for invalid departmentId', async () => {
      const res = await callApi({ url: apiUrl({ departmentId: 'invalid-department' }) });
      expect(res.statusCode).toBe(400);
    });

    it.each(['invalid-user-id', '1.5', '-1'])(
      'should respond with status code 400 for invalid userId: %s',
      async userId => {
        const res = await callApi({ url: apiUrl({ userId }) });
        expect(res.statusCode).toBe(400);
      }
    );

    it('should respond with status code 401 if no Authorization header is provided', async () => {
      const res = await callApi({ headers: {} });
      expect(res.statusCode).toBe(401);
    });

    it('should respond with status code 401 if token is invalid or expired', async () => {
      verifyToken.mockReturnValueOnce(null);
      const res = await callApi();
      expect(res.statusCode).toBe(401);
    });

    it('should respond with status code 404 if user is not found', async () => {
      getDepartmentUser.mockResolvedValueOnce(null);
      const res = await callApi();
      expect(res.statusCode).toBe(404);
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

    it('should return payload matching departmentMember schema', async () => {
      const validSchema = ajv.compile(departmentMember);
      const res = await callApi();
      const valid = validSchema(res.body);
      if (!valid) {
        console.error(validSchema.errors);
      }
      expect(valid).toBe(true);
    });
  });

  describe('Business Logic', () => {
    it('should call getDepartmentUser once with department and user IDs', async () => {
      await callApi();
      expect(getDepartmentUser).toHaveBeenCalledTimes(1);
      expect(getDepartmentUser).toHaveBeenCalledWith(validDepartment, validUserId);
    });

    it('should fall back to username and null color for null role values', async () => {
      getDepartmentUser.mockResolvedValueOnce({
        telegram_id: validUserId,
        telegram: '@username_4560',
        roles: {
          [`rota_${validDepartment}`]: {
            nick: null,
            c: null
          }
        }
      });

      const res = await callApi();
      expect(res.body).toEqual({
        id: validUserId,
        username: '@username_4560',
        nick: '@username_4560',
        color: null
      });
    });
  });
});
