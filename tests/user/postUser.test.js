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

const addUserPermission = jest.fn();
const getUser = jest.fn();

jest.unstable_mockModule('../../src/database.js', () => ({
  default: {
    addUserPermission,
    getUser
  }
}));

const userRouter = (await import('../../src/routes/userRoutes.js')).default;

const app = express();
app.use(express.json());
app.use('/api', userRouter);

const ajv = new Ajv({ allErrors: true, strict: true });

const validDepartment = 'lns';
const invalidDepartment = 'invalid-department';
const apiUrl = ({ departmentId = validDepartment } = {}) =>
  `/api/departments/${departmentId}/users`;

const mockCallerUser = { id: 1230, username: 'test_user' };

const username = '@username';
const nick = 'Nick';
const color = 0;
const validBody = { username, nick, color };

const callApi = createApiRequest(app, {
  method: 'post',
  url: apiUrl(),
  headers: { Authorization: 'Bearer valid-token' },
  body: validBody
});

describe(`POST ${apiUrl()}`, () => {
  beforeAll(() => {
    verifyToken.mockReturnValue(mockCallerUser);
    getUser.mockResolvedValue(generateAdmin(validDepartment, 1230));
    addUserPermission.mockResolvedValue(generateUser(validDepartment, 9999));
  });

  describe('Validation, Authentication, Authorization', () => {
    it('should respond with status code 400 for invalid departmentId', async () => {
      const res = await callApi({ url: apiUrl({ departmentId: invalidDepartment }) });
      expect(res.statusCode).toBe(400);
    });

    it.each([{ nick, color }, { username, color }, { username, nick }, {}, null, undefined])(
      'should respond with status code 400 for incomplete body: %s',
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
      const res = await callApi({ body: undefined });
      expect(res.statusCode).toBe(401);
    });

    it('should respond with status code 403 if non admin performs the operation', async () => {
      getUser.mockResolvedValueOnce(generateUser(validDepartment, mockCallerUser.id));
      const res = await callApi();
      expect(res.statusCode).toBe(403);
    });

    it('should respond with status code 404 if user with the specified username does not exist', async () => {
      addUserPermission.mockResolvedValueOnce(null);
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

    it('response body should match the schema for departmentMember', async () => {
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
      expect(getUser).toHaveBeenCalledWith(1230);
    });

    it('should call addUserPermission once', async () => {
      await callApi();
      expect(addUserPermission).toHaveBeenCalledTimes(1);
      expect(addUserPermission).toHaveBeenCalledWith(validDepartment, username, nick, color);
    });

    it('should trim provided username', async () => {
      await callApi({ body: { ...validBody, username: `  ${username}  ` } });
      expect(addUserPermission.mock.lastCall[1]).toBe(username);
    });

    it('should trim provided nick', async () => {
      await callApi({ body: { ...validBody, nick: `  ${nick}  ` } });
      expect(addUserPermission.mock.lastCall[2]).toBe(nick);
    });

    it('should not call addUserPermission if user is not rota admin', async () => {
      getUser.mockResolvedValueOnce(generateUser(validDepartment, mockCallerUser.id));
      await callApi();
      expect(addUserPermission).toHaveBeenCalledTimes(0);
    });

    it('should cache new user', async () => {
      const setSpy = jest.spyOn(cache, 'set');
      await callApi();

      expect(setSpy).toHaveBeenCalledTimes(1);
      expect(setSpy).toHaveBeenCalledWith(
        `get.user.${validDepartment}.${9999}`,
        expect.anything(),
        expect.anything()
      );
    });

    it('should delete cache for the department', async () => {
      const delSpy = jest.spyOn(cache, 'del');
      await callApi();
      expect(delSpy).toHaveBeenCalledTimes(1);
      expect(delSpy).toHaveBeenCalledWith(`get.users.${validDepartment}`);
    });
  });
});
