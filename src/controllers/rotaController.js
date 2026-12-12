import Joi from 'joi';
import makeCoverters from '../utils/converters.js';
import makeHelpers from '../utils/helpers.js';
import {
  ensureUniqueArray,
  validateBranch,
  validateDayOfWeekArray,
  validateStartDateBeforeEndDate,
  validateTimeRange,
  validateTimeRangeArray,
  validateUserId
} from '../utils/responseValidation.js';

export default function makeRotaController(database) {
  const converters = makeCoverters(database);
  const helpers = makeHelpers(database);

  const rota = async (req, res) => {
    // Validation
    const paramsSchema = Joi.object({
      departmentId: validateBranch.required(),
      date: Joi.date().required()
    });

    const { error: paramsError, value: params } = paramsSchema.validate(req.params);
    if (paramsError) return res.status(400).type('text/plain').send(paramsError.details[0].message);

    // Logic
    const dayEntry = await database.getRota(params.departmentId, params.date);

    if (dayEntry === null) return res.status(404).type('text/plain').send('Day not found');

    const result = await converters.convertListRota(params.departmentId, dayEntry?.rota ?? {});
    return res.json(result);
  };

  const userDuties = async (req, res) => {
    // Validation
    const validationSchema = Joi.object({
      branch: validateBranch.required(),
      userId: validateUserId.required(),
      startDate: Joi.date().required(),
      endDate: Joi.date().required()
    }).custom(validateStartDateBeforeEndDate);

    const { error, value } = validationSchema.validate(req.query);
    if (error) return res.status(400).type('text/plain').send(error.details[0].message);

    // Logic
    const dayArray = await database.getUserDuties(
      value.branch,
      value.userId,
      value.startDate,
      value.endDate
    );

    const result = [];

    dayArray.forEach(dayEntry => {
      const dayDuties = { date: dayEntry.date, hours: [] };

      dayEntry.rota.forEach((timeSlot, index) => {
        if (timeSlot.includes(value.userId)) {
          dayDuties.hours.push(index);
        }
      });

      result.push(dayDuties);
    });

    res.json(result);
  };

  /**
    Updates rota for a particilar day
  */
  const updateRota = async (req, res) => {
    // Validation
    let timeIndex;

    const validationSchema = Joi.object({
      type: Joi.string().valid('remove', 'add').required(),
      branch: validateBranch.required(),
      date: Joi.date().required(),
      timeRange: validateTimeRange.required(),
      userId: validateUserId.required()
    });

    const { error, value } = validationSchema.validate(req.body ?? {});
    if (error) return res.status(400).type('text/plain').send(error.details[0].message);

    try {
      timeIndex = Number(value.timeRange.slice(0, 2));
    } catch {
      return res.status(400).type('text/plain').send('Expect slice(0, 2) of time to be a Number');
    }

    // Logic
    let updatedDayEntry;
    const dayEntry = await database.getRota(value.branch, value.date);

    if (dayEntry === null) {
      return res.status(404).type('text/plain').send('Date not found');
    }

    const isAdmin = await helpers.isRotaAdmin(value.branch, req.user.id);

    if (value.type === 'remove') {
      // Only admins can remove users from rota
      if (!isAdmin) {
        return res.status(403).type('text/plain').send('You must be rota admin to remove users');
      }

      updatedDayEntry = await database.removeUserFromRota(
        value.branch,
        dayEntry._id,
        timeIndex,
        value.userId
      );
    } else if (value.type === 'add') {
      // Return status 404 when atempting to add user not in rota
      if (!(await helpers.isUserInBranch(value.branch, value.userId))) {
        return res.status(404).type('text/plain').send('User is not assigned to this rota');
      }

      // Only admins can add someone else to rota
      if (value.userId !== req.user.id && !isAdmin) {
        return res
          .status(403)
          .type('text/plain')
          .send('You must be rota admin to add someone else');
      }

      const timeSlot = dayEntry.rota[timeIndex];

      if (!timeSlot.includes(value.userId)) {
        timeSlot.push(value.userId);
      }

      updatedDayEntry = await database.addUserToRota(
        value.branch,
        dayEntry._id,
        timeIndex,
        timeSlot
      );
    }

    res.json(await converters.convertListRota(value.branch, updatedDayEntry?.rota ?? {}));

    await helpers.statistic(req.user, value.branch.toUpperCase(), `rota-${value.type}`, {
      date: value.date,
      time: value.timeRange,
      modify: value.userId
    });
  };

  const bulkAssign = async (req, res) => {
    // Validation
    const paramsSchema = Joi.object({
      departmentId: validateBranch.required()
    });

    const bodySchema = Joi.object({
      startDate: Joi.date().required(),
      endDate: Joi.date().required(),
      timeRanges: validateTimeRangeArray.custom(ensureUniqueArray).required(),
      daysOfWeek: validateDayOfWeekArray.custom(ensureUniqueArray).required(),
      userId: validateUserId.required(),
      allowOccupiedSlots: Joi.bool().default(true)
    }).custom(validateStartDateBeforeEndDate);

    const { error: paramsError, value: params } = paramsSchema.validate(req.params);
    if (paramsError) return res.status(400).type('text/plain').send(paramsError.details[0].message);

    const { error: bodyError, value: body } = bodySchema.validate(req.body ?? {});
    if (bodyError) return res.status(400).type('text/plain').send(bodyError.details[0].message);

    const isAdmin = await helpers.isRotaAdmin(params.departmentId, req.user.id);
    if (!isAdmin)
      return res
        .status(403)
        .type('text/plain')
        .send('You must be a rota admin to multi add users to rota');

    const userInBranch = await helpers.isUserInBranch(params.departmentId, body.userId);
    if (!userInBranch)
      return res.status(404).type('text/plain').send('User to add to rota is not found');

    // Logic
    const hours = body.timeRanges.map(range => Number(range.slice(0, 2)));

    const updateObj = await database.addUserToRotaMulti({
      branch: params.departmentId,
      userId: body.userId,
      startDate: body.startDate,
      endDate: body.endDate,
      daysOfWeek: body.daysOfWeek,
      hours: hours,
      allowOccupiedSlots: body.allowOccupiedSlots
    });

    res.json({ modifiedCount: updateObj.modifiedCount });

    await helpers.statistic(req.user, params.departmentId.toUpperCase(), 'rota-add-multi', body);
  };

  const bulkUnassign = async (req, res) => {
    // Validation
    const paramsSchema = Joi.object({
      departmentId: validateBranch.required()
    });

    const bodySchema = Joi.object({
      startDate: Joi.date().required(),
      endDate: Joi.date().required(),
      timeRanges: validateTimeRangeArray.custom(ensureUniqueArray).required(),
      daysOfWeek: validateDayOfWeekArray.custom(ensureUniqueArray).required(),
      userId: validateUserId.required()
    }).custom(validateStartDateBeforeEndDate);

    const { error: paramsError, value: params } = paramsSchema.validate(req.params);
    if (paramsError) return res.status(400).type('text/plain').send(paramsError.details[0].message);

    const { error: bodyError, value: body } = bodySchema.validate(req.body ?? {});
    if (bodyError) return res.status(400).type('text/plain').send(bodyError.details[0].message);

    const isAdmin = await helpers.isRotaAdmin(params.departmentId, req.user.id);
    if (!isAdmin)
      return res
        .status(403)
        .type('text/plain')
        .send('You must be a rota admin to multi add users to rota');

    // Logic
    const hours = body.timeRanges.map(range => Number(range.slice(0, 2)));

    const updateObj = await database.removeUserFromRotaMulti({
      branch: params.departmentId,
      userId: body.userId,
      startDate: body.startDate,
      endDate: body.endDate,
      daysOfWeek: body.daysOfWeek,
      hours: hours
    });

    res.json({ modifiedCount: updateObj.modifiedCount });

    await helpers.statistic(req.user, params.departmentId.toUpperCase(), 'rota-remove-multi', body);
  };

  return {
    rota,
    userDuties,
    updateRota,
    bulkAssign,
    bulkUnassign
  };
}
