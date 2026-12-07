// biome-ignore lint/correctness/noUndeclaredDependencies: @jest/globals is exported by the jest package.
import { beforeAll, describe, expect, jest } from '@jest/globals';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import request from 'supertest';
import { dateRangeStatisticValueSchema } from '../../schemas/dateRangeStatisticValue.schema.js';
import { generateUniqueUsersStats } from '../generators.js';

const makeApp = (await import('../../src/app.js')).default;

const getUniqueUsers = jest.fn();

const app = makeApp({
  getUniqueUsers
});

const ajv = new Ajv({ allErrors: true, strict: true });
addFormats(ajv);

const validDepartment = 'lns';
const invalidDepartment = 'invalid-department';
const apiUrl = (departmentId = validDepartment) =>
  `/api/departments/${departmentId}/statistics/unique-users`;

const dateRanges = [
  ['2025-01-01', '2025-01-31'],
  ['2025-02-01', '2025-02-28']
];
const validBody = { dateRanges };
const variableLengthBodyOptions = [
  { ...validBody, dateRanges: [['2025-01-01', '2025-01-31']] },
  {
    ...validBody,
    dateRanges: [
      ['2025-01-01', '2025-01-31'],
      ['2025-02-01', '2025-02-28']
    ]
  },
  {
    ...validBody,
    dateRanges: [
      ['2025-01-01', '2025-01-31'],
      ['2025-02-01', '2025-02-28'],
      ['2025-03-01', '2025-03-31']
    ]
  }
];

describe(`POST ${apiUrl()}`, () => {
  beforeAll(() => {
    getUniqueUsers.mockResolvedValue(generateUniqueUsersStats(dateRanges));
  });

  describe('Validation, Authentication, Authorization', () => {
    // biome-ignore format: keep each `it` block separate
    it.each([
      {},
      null,
      undefined
    ])('should respond with status code 400 for incomplete body: %s', async body => {
      const res = await request(app).post(apiUrl()).send(body);
      expect(res.statusCode).toBe(400);
    });

    it('should respond with status code 400 if invalid department is provided in params', async () => {
      const res = await request(app).post(apiUrl(invalidDepartment)).send(validBody);
      expect(res.statusCode).toBe(400);
    });

    it('should respond with status code 400 if dateRanges is a valid date range (not array of date ranges)', async () => {
      const res = await request(app)
        .post(apiUrl())
        .send({ dateRanges: ['2025-01-01', '2025-01-31'] });
      expect(res.statusCode).toBe(400);
    });
  });

  // count = undefined: a non empty pipeline output
  // count = 0: no documents returned by the pipeline
  describe.each([undefined, 0])('Response Validation for count %s', count => {
    beforeAll(() => {
      getUniqueUsers.mockResolvedValue(generateUniqueUsersStats(dateRanges, count));
    });

    it('should return status code 200', async () => {
      const res = await request(app).post(apiUrl()).send(validBody);
      expect(res.statusCode).toBe(200);
    });

    it('should specify json in the content type header', async () => {
      const res = await request(app).post(apiUrl()).send(validBody);
      expect(res.headers['content-type']).toEqual(expect.stringContaining('json'));
    });

    it('should return payload matching an array of dateRangeStatisticValueSchema', async () => {
      const validSchema = ajv.compile({
        type: 'array',
        items: dateRangeStatisticValueSchema
      });

      const res = await request(app).post(apiUrl()).send(validBody);
      const valid = validSchema(res.body);
      if (!valid) {
        console.error(validSchema.errors);
      }

      expect(valid).toBe(true);
    });

    it.each(variableLengthBodyOptions)(
      'length of array should be the length of requested dateRanges for: %#',
      async body => {
        getUniqueUsers.mockResolvedValueOnce(
          generateUniqueUsersStats(body.dateRanges, count)
        );
        const res = await request(app).post(apiUrl()).send(body);
        expect(res.body.length).toBe(body.dateRanges.length);
      }
    );
  });

  describe('Business Logic', () => {
    it.each(variableLengthBodyOptions)(
      'should call `getUniqueUsers` once for : %#',
      async body => {
        getUniqueUsers.mockResolvedValueOnce(generateUniqueUsersStats(body.dateRanges));
        await request(app).post(apiUrl()).send(body);

        const expectedDateRanges = body.dateRanges.map(([start, end]) => [
          new Date(start),
          new Date(end)
        ]);

        expect(getUniqueUsers).toHaveBeenCalledTimes(1);
        expect(getUniqueUsers).toHaveBeenCalledWith(validDepartment, expectedDateRanges);
      }
    );
  });
});
