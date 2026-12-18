import { JoiDate } from '@joi/date';
import { differenceInCalendarDays } from 'date-fns';
import dotenv from 'dotenv';
import BaseJoi from 'joi';

dotenv.config();
const Joi = BaseJoi.extend(JoiDate);

export const validateDepartment = Joi.string().valid('lns', 'gp', 'di', 'orel', 'ryaz');
export const validateUserId = Joi.number().integer().positive();
export const validateColor = Joi.number().integer().min(0).max(6).default(0);
export const validateDayOfWeek = Joi.number().integer().min(0).max(6);
export const validateDayOfWeekArray = Joi.array().min(1).max(7).items(validateDayOfWeek);

export const validateTimeSlot = Joi.number().integer().min(0).max(23);
export const validateTimeRange = Joi.string()
  .pattern(/^\d{2}:\d{2}\s?-\s?\d{2}:\d{2}$/)
  .custom((value, helpers) => {
    const hour1 = parseInt(value.slice(0, 2), 10);
    if (hour1 >= 24) {
      return helpers.message('Start hour must be less than 24');
    } else {
      return value;
    }
  });
export const validateTimeRangeArray = Joi.array().min(1).max(24).items(validateTimeRange);

export const validateDateRange = Joi.array()
  .length(2)
  .items(
    Joi.date().format({ format: 'YYYY-MM-DD', utc: true }).required(),
    Joi.date().format({ format: 'YYYY-MM-DD', utc: true }).required()
  )
  .custom((value, helpers) => {
    if (value[0] > value[1]) {
      return helpers.message('startDate must be less than or equal to endDate');
    }
    return value;
  });

export const validateStartDateBeforeEndDate = (value, helpers) => {
  if (value.startDate >= value.endDate) {
    return helpers.message('startDate must be less than endDate');
  }
  return value;
};

export const validateDateRangeWithin = maxDays => (value, helpers) => {
  if (differenceInCalendarDays(value.endDate, value.startDate) > maxDays) {
    return helpers.message(`date range cannot exceed ${maxDays} days`);
  }
  return value;
};

export const ensureUniqueArray = (value, _helpers) => {
  if (!Array.isArray(value)) return value;
  return [...new Set(value)];
};
