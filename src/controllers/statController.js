import Joi from 'joi';
import makeCoverters from '../utils/converters.js';
import makeHelpers from '../utils/helpers.js';
import {
  validateBranch,
  validateDateRange,
  validateUserId
} from '../utils/responseValidation.js';

export default function makeStatController(database) {
  const converters = makeCoverters(database);
  const helpers = makeHelpers(database);

  const timeSeries = async (req, res) => {
    // Validation
    const paramsSchema = Joi.object({
      departmentId: validateBranch.required()
    });
    const bodySchema = Joi.object({
      userIds: Joi.array().min(1).items(validateUserId).required(),
      dateRanges: Joi.array().min(1).items(validateDateRange).required()
    });

    const { error: paramsError, value: params } = paramsSchema.validate(req.params ?? {});
    if (paramsError)
      return res.status(400).type('text/plain').send(paramsError.details[0].message);

    const { error: bodyError, value: body } = bodySchema.validate(req.body ?? {});
    if (bodyError)
      return res.status(400).type('text/plain').send(bodyError.details[0].message);

    // Logic
    const stats = {};

    // Async obtain all pipeline outputs
    const pipelineOutputs = await Promise.all(
      body.dateRanges.map(dateRange =>
        database.getDateRangeStats(params.departmentId, body.userIds, dateRange)
      )
    );

    for (const [index, dateRange] of body.dateRanges.entries()) {
      const pipeline_output = pipelineOutputs[index];

      // An array to account for all returned user ids
      const returnedUserIds = [];

      // For returned users push stats values
      for (const document of pipeline_output) {
        stats[document._id] ??= [];
        stats[document._id].push({
          dateRange: dateRange,
          count: document.count
        });

        returnedUserIds.push(document._id);
      }

      // Identify userIds not returned and fill them with zero
      const notReturnedUserIds = body.userIds.filter(
        userId => !returnedUserIds.includes(userId)
      );

      for (const userId of notReturnedUserIds) {
        stats[userId] ??= [];
        stats[userId].push({
          dateRange: dateRange,
          count: 0
        });
      }
    }

    // Conver userIds to nick names
    const allUserIds = Object.keys(stats);

    const userObjs = await Promise.all(
      allUserIds.map(userId =>
        converters.convertUserId(params.departmentId, Number(userId))
      )
    );

    const notFoundIndex = userObjs.findIndex(userObj => !userObj);
    if (notFoundIndex !== -1) {
      return res
        .status(404)
        .type('text/plain')
        .send(`User not found (ID: ${allUserIds[notFoundIndex]})`);
    }

    const convertedStats = allUserIds.map((userId, index) => {
      const { id, username, nick, color } = userObjs[index];
      return {
        user: { id, username, nick, color },
        data: stats[userId]
      };
    });

    res.json(convertedStats);
  };

  const cumulative = async (req, res) => {
    // Validation
    const paramsSchema = Joi.object({
      departmentId: validateBranch.required()
    });
    const bodySchema = Joi.object({
      userId: validateUserId.required(),
      dateRanges: Joi.array().min(1).items(validateDateRange).required()
    });

    const { error: paramsError, value: params } = paramsSchema.validate(req.params ?? {});
    if (paramsError)
      return res.status(400).type('text/plain').send(paramsError.details[0].message);

    const { error: bodyError, value: body } = bodySchema.validate(req.body ?? {});
    if (bodyError)
      return res.status(400).type('text/plain').send(bodyError.details[0].message);

    // Logic
    const pipeline_output = await database.getCumulativeStats(
      params.departmentId,
      body.userId,
      body.dateRanges
    );

    const result = body.dateRanges.map((range, idx) => ({
      userId: body.userId,
      dateRange: range,
      data: helpers.fillMissingDates(pipeline_output[`range_${idx}`], range[0], range[1])
    }));

    res.json(result);
  };

  const emptyDuties = async (req, res) => {
    // Validation
    const paramsSchema = Joi.object({
      departmentId: validateBranch.required()
    });
    const bodySchema = Joi.object({
      dateRanges: Joi.array().min(1).items(validateDateRange).required()
    });

    const { error: paramsError, value: params } = paramsSchema.validate(req.params ?? {});
    if (paramsError)
      return res.status(400).type('text/plain').send(paramsError.details[0].message);

    const { error: bodyError, value: body } = bodySchema.validate(req.body ?? {});
    if (bodyError)
      return res.status(400).type('text/plain').send(bodyError.details[0].message);

    // Logic
    const pipeline_output = await database.getEmptyDuties(
      params.departmentId,
      body.dateRanges
    );

    const result = body.dateRanges.map((range, idx) => ({
      dateRange: range,
      count: pipeline_output[`range_${idx}`][0]?.count ?? 0
    }));

    res.json(result);
  };

  const takenDuties = async (req, res) => {
    // Validation
    const paramsSchema = Joi.object({
      departmentId: validateBranch.required()
    });
    const bodySchema = Joi.object({
      dateRanges: Joi.array().min(1).items(validateDateRange).required()
    });

    const { error: paramsError, value: params } = paramsSchema.validate(req.params ?? {});
    if (paramsError)
      return res.status(400).type('text/plain').send(paramsError.details[0].message);

    const { error: bodyError, value: body } = bodySchema.validate(req.body ?? {});
    if (bodyError)
      return res.status(400).type('text/plain').send(bodyError.details[0].message);

    // Logic
    const pipeline_output = await database.getTakenDuties(
      params.departmentId,
      body.dateRanges
    );

    const result = body.dateRanges.map((range, idx) => ({
      dateRange: range,
      count: pipeline_output[`range_${idx}`][0]?.count ?? 0
    }));

    res.json(result);
  };

  const uniqueUsers = async (req, res) => {
    // Validation
    const paramsSchema = Joi.object({
      departmentId: validateBranch.required()
    });
    const bodySchema = Joi.object({
      dateRanges: Joi.array().min(1).items(validateDateRange).required()
    });

    const { error: paramsError, value: params } = paramsSchema.validate(req.params ?? {});
    if (paramsError)
      return res.status(400).type('text/plain').send(paramsError.details[0].message);

    const { error: bodyError, value: body } = bodySchema.validate(req.body ?? {});
    if (bodyError)
      return res.status(400).type('text/plain').send(bodyError.details[0].message);

    // Logic
    const pipeline_output = await database.getUniqueUsers(
      params.departmentId,
      body.dateRanges
    );

    const result = body.dateRanges.map((range, idx) => ({
      dateRange: range,
      count: pipeline_output[`range_${idx}`][0]?.count ?? 0
    }));

    res.json(result);
  };

  return {
    timeSeries,
    cumulative,
    emptyDuties,
    takenDuties,
    uniqueUsers
  };
}
