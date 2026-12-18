import { format } from 'date-fns';
import Joi from 'joi';
import { HttpError } from '../errors/httpError.js';
import makeCoverters from '../utils/converters.js';
import makeHelpers from '../utils/helpers.js';
import {
  ensureUniqueArray,
  validateDateRangeWithin,
  validateDayOfWeekArray,
  validateDepartment,
  validateStartDateBeforeEndDate,
  validateTimeRangeArray,
  validateTimeSlot,
  validateUserId
} from '../utils/responseValidation.js';

export default function makeRotaController(database) {
  const converters = makeCoverters(database);
  const helpers = makeHelpers(database);

  const rota = async (req, res) => {
    // Validation
    const paramsSchema = Joi.object({
      departmentId: validateDepartment.required(),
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

  const rotaMultipleDays = async (req, res) => {
    // Validation
    const paramsSchema = Joi.object({
      departmentId: validateDepartment.required()
    });

    const querySchema = Joi.object({
      startDate: Joi.date().required(),
      endDate: Joi.date().required()
    })
      .custom(validateStartDateBeforeEndDate)
      .custom(validateDateRangeWithin(31));

    const { error: paramsError, value: params } = paramsSchema.validate(req.params);
    if (paramsError) return res.status(400).type('text/plain').send(paramsError.details[0].message);

    const { error: queryError, value: query } = querySchema.validate(req.query);
    if (queryError) return res.status(400).type('text/plain').send(queryError.details[0].message);

    // Logic
    const rotaEntries = await database.getRotaMultiple(
      params.departmentId,
      query.startDate,
      query.endDate
    );
    const result = await Promise.all(
      rotaEntries.map(entry => converters.convertListRota(params.departmentId, entry?.rota ?? {}))
    );

    return res.json(result);
  };

  const userDuties = async (req, res) => {
    // Validation
    const paramsSchema = Joi.object({
      departmentId: validateDepartment.required(),
      userId: validateUserId.required()
    });

    const querySchema = Joi.object({
      startDate: Joi.date().required(),
      endDate: Joi.date().required()
    }).custom(validateStartDateBeforeEndDate);

    const { error: paramsError, value: params } = paramsSchema.validate(req.params);
    if (paramsError) return res.status(400).type('text/plain').send(paramsError.details[0].message);

    const { error: queryError, value: query } = querySchema.validate(req.query ?? {});
    if (queryError) return res.status(400).type('text/plain').send(queryError.details[0].message);

    // Logic
    const dayArray = await database.getUserDuties(
      params.departmentId,
      params.userId,
      query.startDate,
      query.endDate
    );

    const result = [];

    dayArray.forEach(dayEntry => {
      const dayDuties = { date: dayEntry.date, hours: [] };

      dayEntry.rota.forEach((timeSlot, index) => {
        if (timeSlot.includes(params.userId)) {
          dayDuties.hours.push(index);
        }
      });

      result.push(dayDuties);
    });

    res.json(result);
  };

  const assign = async (req, res) => {
    // Validation
    const paramsSchema = Joi.object({
      departmentId: validateDepartment.required(),
      date: Joi.date().required(),
      timeSlot: validateTimeSlot.required(),
      userId: validateUserId.required()
    }).external(async (value, joiHelpers) => {
      const callerId = joiHelpers.prefs.context.callerId;

      if (!(await helpers.isUserInDepartment(value.departmentId, callerId))) {
        throw new HttpError(403, 'You are not a member of this department');
      }

      if (!(await helpers.isUserInDepartment(value.departmentId, value.userId))) {
        throw new HttpError(404, 'User to assign is not a member of this department');
      }

      return value;
    });

    let params;
    try {
      params = await paramsSchema.validateAsync(req.params, {
        context: { callerId: req.user.id }
      });
    } catch (error) {
      if (error instanceof HttpError) {
        return res.status(error.status).type('text/plain').send(error.message);
      }
      if (error instanceof Joi.ValidationError) {
        return res.status(400).type('text/plain').send(error.details[0].message);
      }
      throw error;
    }

    // Logic
    // User either has to be adding themselves or be an admin
    if (
      req.user.id === params.userId ||
      (await helpers.isDepartmentAdmin(params.departmentId, req.user.id))
    ) {
      const dayEntry = await database.getRota(params.departmentId, params.date);
      if (dayEntry === null) return res.status(404).type('text/plain').send('Date not found');

      const slot = new Set(dayEntry.rota[params.timeSlot]);
      slot.add(params.userId);

      const updatedDayEntry = await database.addUserToRota(
        params.departmentId,
        dayEntry._id,
        params.timeSlot,
        Array.from(slot)
      );

      res
        .set({
          'Content-Location': `/api/departments/${params.departmentId}/rota/${format(params.date, 'yyyy-MM-dd')}`
        })
        .json(await converters.convertListRota(params.departmentId, updatedDayEntry.rota));

      await helpers.statistic(req.user, params.departmentId.toUpperCase(), 'rota-add', {
        date: params.date,
        time: params.timeSlot,
        modify: params.userId
      });
    } else {
      return res
        .status(403)
        .type('text/plain')
        .send('You must be rota admin to assign someone else');
    }
  };

  const unassign = async (req, res) => {
    // Validation
    const paramsSchema = Joi.object({
      departmentId: validateDepartment.required(),
      date: Joi.date().required(),
      timeSlot: validateTimeSlot.required(),
      userId: validateUserId.required()
    }).external(async (value, joiHelpers) => {
      const callerId = joiHelpers.prefs.context.callerId;

      if (!(await helpers.isDepartmentAdmin(value.departmentId, callerId))) {
        throw new HttpError(403, 'You must be rota admin');
      }

      return value;
    });

    let params;
    try {
      params = await paramsSchema.validateAsync(req.params, {
        context: { callerId: req.user.id }
      });
    } catch (error) {
      if (error instanceof HttpError) {
        return res.status(error.status).type('text/plain').send(error.message);
      }
      if (error instanceof Joi.ValidationError) {
        return res.status(400).type('text/plain').send(error.details[0].message);
      }
      throw error;
    }

    // Logic
    const updatedDayEntry = await database.removeUserFromRota(
      params.departmentId,
      params.date,
      params.timeSlot,
      params.userId
    );

    if (updatedDayEntry === null) return res.status(404).type('text/plain').send('Date not found');

    res
      .set({
        'Content-Location': `/api/departments/${params.departmentId}/rota/${format(params.date, 'yyyy-MM-dd')}`
      })
      .json(await converters.convertListRota(params.departmentId, updatedDayEntry.rota));

    await helpers.statistic(req.user, params.departmentId.toUpperCase(), 'rota-remove', {
      date: params.date,
      time: params.timeSlot,
      modify: params.userId
    });
  };

  const bulkAssign = async (req, res) => {
    // Validation
    const paramsSchema = Joi.object({
      departmentId: validateDepartment.required()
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

    const isAdmin = await helpers.isDepartmentAdmin(params.departmentId, req.user.id);
    if (!isAdmin)
      return res
        .status(403)
        .type('text/plain')
        .send('You must be a rota admin to multi add users to rota');

    const userInDepartment = await helpers.isUserInDepartment(params.departmentId, body.userId);
    if (!userInDepartment)
      return res.status(404).type('text/plain').send('User to add to rota is not found');

    // Logic
    const hours = body.timeRanges.map(range => Number(range.slice(0, 2)));

    const updateObj = await database.addUserToRotaMulti({
      departmentId: params.departmentId,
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
      departmentId: validateDepartment.required()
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

    const isAdmin = await helpers.isDepartmentAdmin(params.departmentId, req.user.id);
    if (!isAdmin)
      return res
        .status(403)
        .type('text/plain')
        .send('You must be a rota admin to multi add users to rota');

    // Logic
    const hours = body.timeRanges.map(range => Number(range.slice(0, 2)));

    const updateObj = await database.removeUserFromRotaMulti({
      departmentId: params.departmentId,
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
    rotaMultipleDays,
    userDuties,
    assign,
    unassign,
    bulkAssign,
    bulkUnassign
  };
}
