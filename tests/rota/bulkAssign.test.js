// biome-ignore lint/correctness/noUndeclaredDependencies: @jest/globals is exported by the jest package.
import { beforeAll, beforeEach, describe, expect, jest } from '@jest/globals';
import Ajv from 'ajv';
import { addDays } from 'date-fns';
import express from 'express';
import { bulkResponse } from '../../schemas/bulk.schema.js';
import { createApiRequest } from '../apiRequest.js';
import { generateAdmin, generateUser } from '../generators.js';

jest.unstable_mockModule('../../src/utils/jwt.js', () => ({
  signToken: jest.fn(),
  verifyToken: jest.fn()
}));
const { verifyToken } = await import('../../src/utils/jwt.js');

const getUser = jest.fn();
const addUserToRotaMulti = jest.fn();

jest.unstable_mockModule('../../src/database.js', () => ({
  default: {
    getUser,
    addUserToRotaMulti
  }
}));

const rotaRouter = (await import('../../src/routes/rotaRoutes.js')).default;
const app = express();
app.use(express.json());
app.use('/api', rotaRouter);

const callerId = 1230;
const mockUser = { id: callerId, username: 'test_user' };
const authToken = 'Bearer valid-token';

const validDepartment = 'lns';
const apiUrl = ({ departmentId = validDepartment } = {}) =>
  `/api/departments/${departmentId}/rota/bulk/assign`;
const startDate = new Date();
const endDate = addDays(startDate, 30);
const timeRanges = ['00:00-01:00', '23:00-24:00'];
const daysOfWeek = [0, 1, 2, 3, 4, 5, 6];
const userId = 4560;
const ajv = new Ajv({ allErrors: true, strict: true });

const validBody = {
  startDate,
  endDate,
  timeRanges,
  daysOfWeek,
  userId
};

const callApi = createApiRequest(app, {
  method: 'post',
  url: apiUrl(),
  headers: { Authorization: authToken },
  body: validBody
});

describe(`POST ${apiUrl()}`, () => {
  beforeAll(() => {
    verifyToken.mockReturnValue(mockUser);
    addUserToRotaMulti.mockResolvedValue({ matchedCout: 5, modifiedCount: 5 });
  });

  beforeEach(() => {
    getUser.mockReset();
    getUser
      .mockResolvedValueOnce(generateAdmin(validDepartment, callerId))
      .mockResolvedValueOnce(generateUser(validDepartment, 4560));
  });

  describe('Validation, Authentication, Authorization', () => {
    it('should respond with status code 400 for invalid departmentId', async () => {
      const res = await callApi({ url: apiUrl({ departmentId: 'invalid-department' }) });
      expect(res.statusCode).toBe(400);
    });

    it.each([
      { endDate, timeRanges, daysOfWeek, userId },
      { startDate, timeRanges, daysOfWeek, userId },
      { startDate, endDate, daysOfWeek, userId },
      { startDate, endDate, timeRanges, userId },
      { startDate, endDate, timeRanges, daysOfWeek },
      {},
      undefined,
      null
    ])('should respond with status code 400 for incomplete body: %j', async body => {
      const res = await callApi({ body });
      expect(res.statusCode).toBe(400);
    });

    it('should respond with status code 400 when startDate is larger than endDate', async () => {
      const res = await callApi({ body: { ...validBody, endDate: startDate, startDate: endDate } });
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

    it('should respond with status code 403 if non admin calls the endpoint', async () => {
      getUser.mockReset();
      getUser
        .mockResolvedValueOnce(generateUser(validDepartment, callerId))
        .mockResolvedValueOnce(generateUser(validDepartment, 4560));
      const res = await callApi();
      expect(res.statusCode).toBe(403);
    });

    it('should respond with status code 403 if unable to find admin user', async () => {
      getUser.mockReset();
      getUser.mockResolvedValueOnce(null);
      const res = await callApi();
      expect(res.statusCode).toBe(403);
    });

    it('should respond with status code 404 if unable to find user', async () => {
      getUser.mockReset();
      getUser
        .mockResolvedValueOnce(generateAdmin(validDepartment, callerId))
        .mockResolvedValueOnce(null);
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

    it('response should match the bulkResponse schema', async () => {
      const validSchema = ajv.compile(bulkResponse);
      const res = await callApi();
      const valid = validSchema(res.body);
      if (!valid) {
        console.error(validSchema.errors);
      }
      expect(valid).toBe(true);
    });
  });

  describe('Business Logic', () => {
    it('should call `getUser` once if non admin calls the endpoint', async () => {
      getUser.mockReset();
      getUser
        .mockResolvedValueOnce(generateUser(validDepartment, callerId))
        .mockResolvedValueOnce(generateUser(validDepartment, 4560));

      await callApi();

      expect(getUser).toHaveBeenCalledTimes(1);
      expect(getUser).toHaveBeenCalledWith(callerId);
    });

    it('should call `getUser` twice (to check calling user and the user to add to rota)', async () => {
      await callApi();
      expect(getUser).toHaveBeenCalledTimes(2);
      expect(getUser).toHaveBeenNthCalledWith(1, callerId);
      expect(getUser).toHaveBeenLastCalledWith(4560);
    });

    it('should call `addUserToRotaMulti`', async () => {
      await callApi();
      expect(addUserToRotaMulti).toHaveBeenCalledTimes(1);
      expect(addUserToRotaMulti).toHaveBeenCalledWith({
        departmentId: validDepartment,
        userId,
        startDate,
        endDate,
        daysOfWeek,
        hours: [0, 23],
        allowOccupiedSlots: true
      });
    });
  });
});
