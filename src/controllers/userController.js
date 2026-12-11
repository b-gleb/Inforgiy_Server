import Joi from 'joi';
import cache, { longTTL } from '../utils/cache.js';
import makeHelpers from '../utils/helpers.js';
import { validateBranch, validateColor, validateUserId } from '../utils/responseValidation.js';

export default function makeUserController(database) {
  const helpers = makeHelpers(database);

  const getUsers = async (req, res) => {
    // Validation
    const paramsSchema = Joi.object({
      departmentId: validateBranch.required()
    });

    const { error: paramsError, value: params } = paramsSchema.validate(req.params ?? {});
    if (paramsError) return res.status(400).type('text/plain').send(paramsError.details[0].message);

    // Logic
    const cacheKey = `get.users.${params.departmentId}`;
    let userArray = cache.get(cacheKey);

    if (userArray === undefined) {
      const userEntries = await database.getBranchUsers(params.departmentId);

      userArray = userEntries.map(user => ({
        id: user.telegram_id,
        username: user.telegram,
        nick: user?.roles[`rota_${params.departmentId}`]?.nick ?? user.telegram,
        color: user?.roles[`rota_${params.departmentId}`]?.c ?? null
      }));

      // Cache the full array
      cache.set(cacheKey, userArray, longTTL);

      // Cache each user individually
      userArray.forEach(user => {
        cache.set(`get.user.${params.departmentId}.${user.id}`, user, longTTL);
      });
    }

    res.json(userArray);
  };

  const userDetail = async (req, res) => {
    // Validation
    const paramsSchema = Joi.object({
      userId: validateUserId.required()
    });

    const { error: paramsError, value: params } = paramsSchema.validate(req.params ?? {});
    if (paramsError) return res.status(400).type('text/plain').send(paramsError.details[0].message);

    if (req.user.id !== params.userId)
      return res.status(403).type('text/plain').send('Not authorised to view this user entry');

    // Logic
    const userEntry = await database.getUser(params.userId);

    if (userEntry === null) return res.status(404).type('text/plain').send('User not found');

    const departments = Object.entries(userEntry.roles)
      .filter(([key, value]) => key.startsWith('rota_') && value !== null)
      .map(([key, value]) => {
        const department = key.replace('rota_', '');

        return {
          department,
          nick: value.nick,
          color: value.c,
          isAdmin: Object.hasOwn(userEntry.roles, `admin_rota_${department}`)
        };
      });

    return res.json({
      id: userEntry.telegram_id,
      username: userEntry.telegram,
      departments
    });
  };

  const postUsers = async (req, res) => {
    // Validation
    const paramsSchema = Joi.object({
      departmentId: validateBranch.required()
    });

    const bodySchema = Joi.object({
      username: Joi.string().required(),
      nick: Joi.string().required(),
      color: validateColor.required()
    });

    const { error: paramsError, value: params } = paramsSchema.validate(req.params);
    if (paramsError) return res.status(400).type('text/plain').send(paramsError.details[0].message);

    const { error: bodyError, value: body } = bodySchema.validate(req.body ?? {});
    if (bodyError) return res.status(400).type('text/plain').send(bodyError.details[0].message);

    if (!(await helpers.isRotaAdmin(params.departmentId, req.user.id))) {
      return res.status(403).type('text/plain').send('You must be a rota admin');
    }

    // Logic
    const updatedUser = await database.addUserPermission(
      params.departmentId,
      body.username.trim(),
      body.nick.trim(),
      body.color
    );

    if (updatedUser === null) {
      return res.status(404).type('text/plain').send('User not found');
    }

    const userObj = {
      id: updatedUser.telegram_id,
      username: updatedUser.telegram,
      nick: updatedUser.roles[`rota_${params.departmentId}`]?.nick ?? updatedUser.telegram,
      color: updatedUser.roles[`rota_${params.departmentId}`]?.c ?? 0
    };

    res.json(userObj);

    cache.set(`get.user.${params.departmentId}.${userObj.id}`, userObj, longTTL);
    cache.del(`get.users.${params.departmentId}`);

    await helpers.statistic(
      req.user,
      params.departmentId.toUpperCase(),
      'rota-update-user',
      userObj
    );
  };

  const patchUser = async (req, res) => {
    // Validation
    const paramsSchema = Joi.object({
      departmentId: validateBranch.required(),
      userId: validateUserId.required()
    });

    const bodySchema = Joi.object({
      nick: Joi.string().min(1),
      color: validateColor
    }).or('nick', 'color');

    const { error: paramsError, value: params } = paramsSchema.validate(req.params);
    if (paramsError) return res.status(400).type('text/plain').send(paramsError.details[0].message);

    const { error: bodyError, value: body } = bodySchema.validate(req.body ?? {});
    if (bodyError) return res.status(400).type('text/plain').send(bodyError.details[0].message);

    if (!(await helpers.isRotaAdmin(params.departmentId, req.user.id))) {
      return res.status(403).type('text/plain').send('You must be a rota admin');
    }

    // Logic
    const updatedUser = await database.updateUser({
      departmentId: params.departmentId,
      userId: params.userId,
      nick: body.nick.trim(),
      color: body.color
    });

    if (updatedUser === null) {
      return res.status(404).type('text/plain').send('User not found');
    }

    const userObj = {
      id: updatedUser.telegram_id,
      username: updatedUser.telegram,
      nick: updatedUser.roles[`rota_${body.departmentId}`]?.nick ?? updatedUser.telegram,
      color: updatedUser.roles[`rota_${body.departmentId}`]?.c ?? 0
    };

    res.json(userObj);

    cache.set(`get.user.${params.departmentId}.${userObj.id}`, userObj, longTTL);
    cache.del(`get.users.${params.departmentId}`);

    await helpers.statistic(
      req.user,
      params.departmentId.toUpperCase(),
      'rota-update-user',
      userObj
    );
  };

  const deleteUser = async (req, res) => {
    // Validation
    const paramsSchema = Joi.object({
      departmentId: validateBranch.required(),
      userId: validateUserId.required()
    });

    const { error: paramsError, value: params } = paramsSchema.validate(req.params);
    if (paramsError) return res.status(400).type('text/plain').send(paramsError.details[0].message);

    if (!(await helpers.isRotaAdmin(params.departmentId, req.user.id))) {
      return res.status(403).type('text/plain').send('You must be a rota admin');
    }

    // Logic
    const removedUser = await database.removeUserPermission(params.departmentId, params.userId);

    // Update cache
    cache.del([
      `get.users.${params.departmentId}`,
      `get.user.${params.departmentId}.${params.userId}`
    ]);

    if (removedUser.matchedCount === 1) {
      res.sendStatus(204);
      await helpers.statistic(req.user, params.departmentId.toUpperCase(), 'rota-remove-user', {
        modify: params.userId
      });
    } else {
      res.status(404).type('text/plain').send('User not found');
    }
  };

  const updateUser = async (req, res) => {
    // Validation
    const validationSchema = Joi.object({
      branch: validateBranch.required(),
      userObj: Joi.object({
        id: validateUserId.allow(null),
        username: Joi.string(),
        nick: Joi.string().required(),
        color: validateColor
      })
        .or('id', 'username')
        .required()
    });

    const { error, value } = validationSchema.validate(req.body ?? {});
    if (error) return res.status(400).type('text/plain').send(error.details[0].message);

    if (!(await helpers.isRotaAdmin(value.branch, req.user.id))) {
      return res.status(403).type('text/plain').send('You must be a rota admin');
    }

    // Logic
    let updatedUser;

    if (value.userObj.id) {
      // Update permissions of user with current rota access
      updatedUser = await database.updateUser(
        value.branch,
        value.userObj.id,
        value.userObj.nick,
        value.userObj.color
      );
    } else if (!value.userObj.id && value.userObj.username) {
      // Add rota access to a user in DB
      updatedUser = await database.addUserPermission(
        value.branch,
        value.userObj.username,
        value.userObj.nick,
        value.userObj.color
      );
    }

    let userObj;

    if (updatedUser !== null) {
      userObj = {
        id: updatedUser.telegram_id,
        username: updatedUser.telegram,
        nick: updatedUser.roles[`rota_${value.branch}`]?.nick ?? updatedUser.telegram,
        color: updatedUser.roles[`rota_${value.branch}`]?.c ?? 0
      };

      res.json(userObj);

      // delete cache
      // TODO: When add/update logic is split cache needs to be updated instead of deleted
      // complicated to do now, because of coupled logic
      cache.del(`get.user.${value.branch}.${value.userObj.id}`);
      cache.del(`get.users.${value.branch}`);

      await helpers.statistic(
        req.user,
        value.branch.toUpperCase(),
        'rota-update-user',
        value.userObj
      );
    } else {
      return res.status(404).type('text/plain').send('User not found');
    }
  };

  return {
    getUsers,
    userDetail,
    postUsers,
    patchUser,
    deleteUser
  };
}
