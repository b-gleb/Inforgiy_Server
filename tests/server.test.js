// biome-ignore lint/correctness/noUndeclaredDependencies: @jest/globals is exported by the jest package.
import { describe, expect, jest } from '@jest/globals';
import request from 'supertest';
import defaultRouter from '../src/routes/defaultRoutes.js';

const makeApp = (await import('../src/app.js')).default;
const app = makeApp({});

describe('UNKNOWN ENDPOINT', () => {
  it('should return status code 404 when calling an unknown endpoint', async () => {
    const res = await request(app).get('/api/endpoint-not-found');
    expect(res.statusCode).toBe(404);
  });
});

describe('SERVER ERROR HANDLER', () => {
  defaultRouter.get('/server-error', (_req, _res, next) => {
    next(new Error('Test server error'));
  });

  it('should return status code 500 when an endpoint throws', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    const res = await request(app).get('/api/server-error');

    expect(res.statusCode).toBe(500);

    errorSpy.mockRestore();
  });
});
