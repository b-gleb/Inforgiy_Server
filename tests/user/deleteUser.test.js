// biome-ignore lint/correctness/noUndeclaredDependencies: @jest/globals is exported by the jest package.
import { beforeAll, describe, expect, jest } from '@jest/globals';
import express from 'express';
import cache from '../../src/utils/cache.js';
import { createApiRequest } from '../apiRequest.js';
import { generateAdmin, generateUser } from '../generators.js';

jest.unstable_mockModule('../../src/utils/jwt.js', () => ({
  signToken: jest.fn(),
  verifyToken: jest.fn()
}));
const { verifyToken } = await import('../../src/utils/jwt.js');

const getUser = jest.fn();
const removeUserPermission = jest.fn();

jest.unstable_mockModule('../../src/database.js', () => ({
  default: {
    getUser,
    removeUserPermission
  }
}));

const userRouter = (await import('../../src/routes/userRoutes.js')).default;

const app = express();
app.use(express.json());
app.use('/api', userRouter);

const validDepartment = 'lns';
const validUser = '4560';
const apiUrl = ({ departmentId = validDepartment, userId = validUser } = {}) =>
  `/api/departments/${departmentId}/users/${userId}`;

const callerId = 1230;
const mockUser = { id: callerId, username: 'test_user' };

const callApi = createApiRequest(app, {
  method: 'delete',
  url: apiUrl(),
  headers: { Authorization: 'Bearer valid-token' }
});

describe(`DELETE ${apiUrl()}`, () => {
  beforeAll(() => {
    verifyToken.mockReturnValue(mockUser);
    getUser.mockResolvedValue(generateAdmin(validDepartment, callerId));
    removeUserPermission.mockResolvedValue({ matchedCount: 1 });
  });

  describe('Validation, Authentication, Authorization', () => {
    it('should respond with status code 400 for invalid departmentId', async () => {
      const res = await callApi({ url: apiUrl({ departmentId: 'invalid-department' }) });
      expect(res.statusCode).toBe(400);
    });

    it('should respond with status code 400 for invalid userId', async () => {
      const res = await callApi({ url: apiUrl({ userId: 'invalid-userid' }) });
      expect(res.statusCode).toBe(400);
    });

    it('should respond with status code 401 if no Authorization header is provided', async () => {
      const res = await callApi({ headers: {} });
      expect(res.statusCode).toBe(401);
    });

    it('should respond with status code 401 if token is invalid or expired', async () => {
      verifyToken.mockReturnValueOnce(null);
      const res = await callApi();
      expect(res.statusCode).toBe(401);
    });

    it('should respond with status code 403 if non admin performs the operation', async () => {
      getUser.mockResolvedValueOnce(generateUser(validDepartment, callerId));
      const res = await callApi();
      expect(res.statusCode).toBe(403);
    });
  });

  describe('Response Validation', () => {
    it('should respond with status code 204', async () => {
      const res = await callApi();
      expect(res.statusCode).toBe(204);
    });

    it('should respond with status code 404 if user to modify is not found', async () => {
      removeUserPermission.mockResolvedValueOnce({ matchedCount: 0 });
      const res = await callApi();
      expect(res.statusCode).toBe(404);
    });

    it('should respond with no content', async () => {
      const res = await callApi();
      expect(res.body).toEqual({});
      expect(res.text).toBe('');
    });
  });

  describe('Business Logic', () => {
    it('should call isDepartmentAdmin() once', async () => {
      await callApi();

      expect(getUser).toHaveBeenCalledTimes(1);
      expect(getUser).toHaveBeenCalledWith(callerId);
    });

    it('should call removeUserPermission() once', async () => {
      await callApi();

      expect(removeUserPermission).toHaveBeenCalledTimes(1);
      expect(removeUserPermission).toHaveBeenCalledWith(validDepartment, 4560);
    });

    it('should not call removeUserPermission() if non admin performs the operation', async () => {
      getUser.mockResolvedValueOnce(generateUser(validDepartment, callerId));
      await callApi();

      expect(removeUserPermission).toHaveBeenCalledTimes(0);
    });

    it('should delete cached entries', async () => {
      const delSpy = jest.spyOn(cache, 'del');
      await callApi();

      expect(delSpy).toHaveBeenCalledWith([
        `get.users.${validDepartment}`,
        `get.user.${validDepartment}.${validUser}`
      ]);
    });
  });
});
