// biome-ignore lint/correctness/noUndeclaredDependencies: @jest/globals is exported by the jest package.
import { beforeAll, beforeEach, describe, expect, jest } from '@jest/globals';
import express from 'express';
import { createApiRequest } from '../apiRequest.js';

jest.unstable_mockModule('../../src/utils/jwt.js', () => ({
  verifyToken: jest.fn()
}));

const { verifyToken } = await import('../../src/utils/jwt.js');
const { authenticate } = await import('../../src/middleware/auth.js');

function makeApp() {
  const app = express();
  app.use(express.json());
  app.post('/protected', authenticate, (_req, res) => {
    res.status(200).json({ ok: true });
  });
  return app;
}

const app = makeApp();
const apiUrl = () => '/protected';
const callApi = createApiRequest(app, {
  method: 'post',
  url: apiUrl(),
  headers: { Authorization: 'Bearer valid-token' }
});

describe('authenticate middleware', () => {
  const mockPayload = {
    id: 1230,
    username: 'test'
  };

  beforeAll(() => {
    verifyToken.mockReturnValue(mockPayload);
  });

  beforeEach(() => {
    verifyToken.mockClear();
  });

  describe('Validation, Authentication, Authorization', () => {
    it('should respond with 401 when Authorization header is missing', async () => {
      const res = await callApi({ headers: {} });

      expect(res.statusCode).toBe(401);
      expect(res.text).toBe('No valid authorization header');
      expect(verifyToken).not.toHaveBeenCalled();
    });

    it('should respond with 401 when Authorization header has no Bearer prefix', async () => {
      const res = await callApi({ headers: { Authorization: 'some-token' } });

      expect(res.statusCode).toBe(401);
      expect(res.text).toBe('No valid authorization header');
      expect(verifyToken).not.toHaveBeenCalled();
    });

    it('should respond with 401 when the token is invalid or expired', async () => {
      verifyToken.mockReturnValueOnce(null);
      const res = await callApi({ headers: { Authorization: 'Bearer expired-token' } });

      expect(res.statusCode).toBe(401);
      expect(res.text).toBe('Invalid or expired token');
      expect(verifyToken).toHaveBeenCalledTimes(1);
    });
  });

  describe('Response Validation', () => {
    it('should allow access with a valid Bearer token', async () => {
      const res = await callApi();

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({ ok: true });
    });
  });

  describe('Business Logic', () => {
    it('should call verifyToken once with the token', async () => {
      await callApi();

      expect(verifyToken).toHaveBeenCalledTimes(1);
      expect(verifyToken).toHaveBeenCalledWith('valid-token');
    });
  });
});
