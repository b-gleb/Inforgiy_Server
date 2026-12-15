import Joi from 'joi';
import cache, { longTTL } from '../utils/cache.js';
import { validateDepartment } from '../utils/responseValidation.js';

export default function makeDepartmentController(database) {
  const getDepartments = async (_req, res) => {
    const cacheKey = 'get.departments';
    let departmentArray = cache.get(cacheKey);

    if (departmentArray === undefined) {
      const departmentEntries = await database.getDepartments();

      departmentArray = departmentEntries.map(entry => ({
        id: entry.id,
        name: entry.name,
        maxDuties: entry.maxDuties
      }));

      // Cache the full array
      cache.set(cacheKey, departmentArray, longTTL);

      // Cache each department individually
      departmentArray.forEach(department => {
        cache.set(`get.department.${department.id}`, department, longTTL);
      });
    }

    return res.json(departmentArray);
  };

  const getDepartmentById = async (req, res) => {
    const paramsSchema = Joi.object({
      departmentId: validateDepartment.required()
    });

    const { error: paramsError, value: params } = paramsSchema.validate(req.params ?? {});
    if (paramsError) return res.status(400).type('text/plain').send(paramsError.details[0].message);

    const cacheKey = `get.department.${params.departmentId}`;
    let departmentEntry = cache.get(cacheKey);

    if (departmentEntry === undefined) {
      departmentEntry = await database.getDepartmentById(params.departmentId);
      cache.set(cacheKey, departmentEntry, longTTL);
    }

    return res.json(departmentEntry);
  };

  return {
    getDepartments,
    getDepartmentById
  };
}
