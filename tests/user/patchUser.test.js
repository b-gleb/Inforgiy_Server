// biome-ignore lint/correctness/noUndeclaredDependencies: @jest/globals is exported by the jest package.
import { beforeAll, describe, expect, jest } from '@jest/globals';
import Ajv from 'ajv';
import express from 'express';
import { departmentMember } from '../../schemas/departmentMember.schema.js';
import cache from '../../src/utils/cache.js';
import { createApiRequest } from '../apiRequest.js';
import { generateAdmin, generateUser } from '../generators.js';

jest.unstable_mockModule('../../src/utils/jwt.js', () => ({
  signToken: jest.fn(),
  verifyToken: jest.fn()
}));
const { verifyToken } = await import('../../src/utils/jwt.js');

const getUser = jest.fn();
const updateUser = jest.fn();

jest.unstable_mockModule('../../src/database.js', () => ({
  default: {
    getUser,
    updateUser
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

const nick = 'Nick';
const color = 2;
const validBody = { nick, color };
const updatedUser = generateUser(validDepartment, Number(validUser));
updatedUser.roles[`rota_${validDepartment}`] = { nick, c: color };
const ajv = new Ajv({ allErrors: true, strict: true });

const callApi = createApiRequest(app, {
  method: 'patch',
  url: apiUrl(),
  headers: { Authorization: 'Bearer valid-token' },
  body: validBody
});

describe(`PATCH ${apiUrl()}`, () => {
  beforeAll(() => {
    verifyToken.mockReturnValue(mockUser);
    getUser.mockResolvedValue(generateAdmin(validDepartment, callerId));
    updateUser.mockResolvedValue(updatedUser);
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

    it.each([{ nick: '' }, { nick: '   ' }, {}, undefined])(
      'should respond with status code 400 for invalid body: %j',
      async body => {
        const res = await callApi({ body });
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

    it('should respond with status code 403 if non admin performs the operation', async () => {
      getUser.mockResolvedValueOnce(generateUser(validDepartment, callerId));
      const res = await callApi();
      expect(res.statusCode).toBe(403);
    });

    it('should respond with status code 404 if user to patch does not exist', async () => {
      updateUser.mockResolvedValueOnce(null);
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

    it('should respond with body matching departmentMember schema', async () => {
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
    it('should call isDepartmentAdmin once', async () => {
      await callApi();
      expect(getUser).toHaveBeenCalledTimes(1);
      expect(getUser).toHaveBeenCalledWith(callerId);
    });

    it('should call updateUser once', async () => {
      await callApi();
      expect(updateUser).toHaveBeenCalledTimes(1);
      expect(updateUser).toHaveBeenCalledWith({
        departmentId: validDepartment,
        userId: Number(validUser),
        nick,
        color
      });
    });

    it('should not call updateUser if non admin performs the action', async () => {
      getUser.mockResolvedValueOnce(generateUser(validDepartment, callerId));
      await callApi();
      expect(updateUser).not.toHaveBeenCalled();
    });

    it('should trim provided nickname', async () => {
      await callApi({ body: { ...validBody, nick: `  ${nick}  ` } });
      expect(updateUser).toHaveBeenCalledWith({
        departmentId: validDepartment,
        userId: Number(validUser),
        nick,
        color
      });
    });

    it('should allow updating only the nickname', async () => {
      await callApi({ body: { nick } });
      expect(updateUser).toHaveBeenCalledWith({
        departmentId: validDepartment,
        userId: Number(validUser),
        nick,
        color: undefined
      });
    });

    it('should allow updating only the color', async () => {
      await callApi({ body: { color } });
      expect(updateUser).toHaveBeenCalledWith({
        departmentId: validDepartment,
        userId: Number(validUser),
        nick: undefined,
        color
      });
    });

    it('should set cache for the updated user', async () => {
      const setSpy = jest.spyOn(cache, 'set');
      await callApi();

      expect(setSpy).toHaveBeenCalledTimes(1);
      expect(setSpy).toHaveBeenCalledWith(
        `get.user.${validDepartment}.${validUser}`,
        {
          id: Number(validUser),
          username: updatedUser.telegram,
          nick,
          color
        },
        expect.anything()
      );
    });

    it('should delete department cache', async () => {
      const delSpy = jest.spyOn(cache, 'del');
      await callApi();

      expect(delSpy).toHaveBeenCalledTimes(1);
      expect(delSpy).toHaveBeenCalledWith(`get.users.${validDepartment}`);
    });
  });
});
