// biome-ignore lint/correctness/noUndeclaredDependencies: @jest/globals is exported by the jest package.
import { beforeEach, describe, expect, jest } from '@jest/globals';
import Ajv from 'ajv';
import express from 'express';
import { rotaSchema } from '../../schemas/rota.schema.js';
import { createApiRequest } from '../apiRequest.js';
import { generateAdmin, generateUser } from '../generators.js';

jest.unstable_mockModule('../../src/utils/jwt.js', () => ({
  signToken: jest.fn(),
  verifyToken: jest.fn()
}));
const { verifyToken } = await import('../../src/utils/jwt.js');

const getUser = jest.fn();
const removeUserFromRota = jest.fn();
const getUserRegion = jest.fn();
const logUsageStatistics = jest.fn();

jest.unstable_mockModule('../../src/database.js', () => ({
  default: {
    getUser,
    removeUserFromRota,
    getUserRegion,
    logUsageStatistics
  }
}));

const rotaRouter = (await import('../../src/routes/rotaRoutes.js')).default;
const app = express();
app.use(express.json());
app.use('/api', rotaRouter);

const validDepartment = 'lns';
const date = '2026-01-01';
const timeSlot = '5';
const callerId = 1230;
const targetUserId = 4560;
const mockCaller = { id: callerId, username: 'test_user' };
const apiUrl = ({
  departmentId = validDepartment,
  requestedDate = date,
  requestedTimeSlot = timeSlot,
  userId = targetUserId
} = {}) => `/api/departments/${departmentId}/rota/${requestedDate}/${requestedTimeSlot}/${userId}`;
const ajv = new Ajv({ allErrors: true, strict: true });
const emptyRota = () => Array.from({ length: 24 }, () => []);
const updatedDayEntry = { rota: emptyRota() };
const callApi = createApiRequest(app, {
  method: 'delete',
  url: apiUrl(),
  headers: { Authorization: 'Bearer valid-token' }
});

describe(`DELETE ${apiUrl()}`, () => {
  beforeEach(() => {
    verifyToken.mockReset().mockReturnValue(mockCaller);
    getUser.mockReset().mockResolvedValue(generateAdmin(validDepartment, callerId));
    removeUserFromRota.mockReset().mockResolvedValue(updatedDayEntry);
    getUserRegion.mockReset().mockResolvedValue('test-region');
    logUsageStatistics.mockReset().mockResolvedValue({});
  });

  describe('Validation, Authentication, Authorization', () => {
    it.each([
      { departmentId: 'invalid-department' },
      { requestedDate: 'invalid-date' },
      { requestedTimeSlot: '24' },
      { requestedTimeSlot: 'invalid-slot' },
      { userId: 'invalid-user-id' }
    ])('should respond with status code 400 for invalid parameters: %j', async params => {
      const res = await callApi({ url: apiUrl(params) });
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

    it('should respond with status code 403 if caller is not a rota admin', async () => {
      getUser.mockResolvedValue(generateUser(validDepartment, callerId));
      const res = await callApi();
      expect(res.statusCode).toBe(403);
      expect(removeUserFromRota).not.toHaveBeenCalled();
    });

    it('should respond with status code 404 if date to modify is not found', async () => {
      removeUserFromRota.mockResolvedValueOnce(null);
      const res = await callApi();
      expect(res.statusCode).toBe(404);
    });
  });

  describe('Response Validation', () => {
    it('should return status code 200', async () => {
      const res = await callApi();
      expect(res.statusCode).toBe(200);
    });

    it('should specify json in the content type header', async () => {
      const res = await callApi();
      expect(res.headers['content-type']).toEqual(expect.stringContaining('json'));
    });

    it('should specify content location for the rota entry', async () => {
      const res = await callApi();
      expect(res.headers['content-location']).toBe(
        `/api/departments/${validDepartment}/rota/${date}`
      );
    });

    it('should respond with body matching rota schema', async () => {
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
    it('should call removeUserFromRota with the requested department, date, slot, and user', async () => {
      await callApi();
      expect(removeUserFromRota).toHaveBeenCalledTimes(1);
      expect(removeUserFromRota).toHaveBeenCalledWith(
        validDepartment,
        new Date(date),
        Number(timeSlot),
        targetUserId
      );
    });
  });
});
