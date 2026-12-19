import dotenv from 'dotenv';
import { MongoClient, ServerApiVersion } from 'mongodb';

dotenv.config();

let mongo_client;
let mongo_db;

export const initializeMongoDB = async () => {
  mongo_client = new MongoClient(process.env.MONGO_URI, {
    serverApi: {
      version: ServerApiVersion.v1,
      strict: false,
      deprecationErrors: true
    }
  });

  await mongo_client.connect();
  mongo_db = mongo_client.db(process.env.DB_NAME);
  console.log('Connected to MongoDB');
  return mongo_client;
};

////////////////
// DEPARTMENT //
////////////////
export async function getDepartments() {
  const cursor = mongo_db.collection('rota').find({}, { projection: { _id: 0 } });
  return await cursor.toArray();
}

export async function getDepartmentById(id) {
  const entry = await mongo_db.collection('rota').findOne({ id: id }, { projection: { _id: 0 } });
  return entry;
}

//////////
// ROTA //
//////////
export async function getRota(departmentId, date) {
  const entry = await mongo_db.collection(`rota_${departmentId}`).findOne({ date: date });
  return entry;
}

export async function getRotaMultiple(departmentId, startDate, endDate) {
  const cursor = mongo_db.collection(`rota_${departmentId}`).find(
    {
      $and: [{ date: { $gte: startDate } }, { date: { $lte: endDate } }]
    },
    {
      sort: { date: 1 }
    }
  );

  return await cursor.toArray();
}

export async function getUserDuties(departmentId, userId, startDate, endDate) {
  const cursor = mongo_db.collection(`rota_${departmentId}`).find(
    {
      $and: [{ date: { $gte: startDate } }, { date: { $lte: endDate } }],
      rota: { $elemMatch: { $elemMatch: { $eq: userId } } }
    },
    { sort: { date: 1 } }
  );
  const entriesArray = await cursor.toArray();
  return entriesArray;
}

export async function addUserToRota(departmentId, _id, timeIndex, timeSlot) {
  const entry = await mongo_db.collection(`rota_${departmentId}`).findOneAndUpdate(
    { _id: _id },
    { $set: { [`rota.${timeIndex}`]: timeSlot } },
    {
      returnDocument: 'after'
    }
  );
  return entry;
}

export async function addUserToRotaMulti({
  departmentId,
  userId,
  startDate,
  endDate,
  daysOfWeek,
  hours,
  allowOccupiedSlots
}) {
  const baseQuery = {
    $expr: {
      $and: [
        { $gte: ['$date', startDate] },
        { $lte: ['$date', endDate] },
        {
          $in: [{ $mod: [{ $add: [{ $dayOfWeek: '$date' }, 5] }, 7] }, daysOfWeek]
        }
      ]
    }
  };

  if (allowOccupiedSlots === true) {
    const updateObj = await mongo_db.collection(`rota_${departmentId}`).updateMany(baseQuery, {
      $addToSet: Object.fromEntries(hours.map(hour => [`rota.${hour}`, userId]))
    });

    return { modifiedCount: updateObj.modifiedCount * hours.length };
  } else {
    const updateResults = await Promise.all(
      hours.map(hour =>
        mongo_db
          .collection(`rota_${departmentId}`)
          .updateMany(
            { ...baseQuery, [`rota.${hour}`]: [] },
            { $addToSet: { [`rota.${hour}`]: userId } }
          )
      )
    );

    const modifiedCount = updateResults.reduce(
      (sum, updateObj) => sum + updateObj.modifiedCount,
      0
    );
    return { modifiedCount };
  }
}

export async function removeUserFromRota(departmentId, date, timeIndex, userId) {
  const entry = await mongo_db.collection(`rota_${departmentId}`).findOneAndUpdate(
    { date },
    { $pull: { [`rota.${timeIndex}`]: userId } },
    {
      returnDocument: 'after'
    }
  );
  return entry;
}

export async function removeUserFromRotaMulti({
  departmentId,
  userId,
  startDate,
  endDate,
  daysOfWeek,
  hours
}) {
  const updateObj = await mongo_db.collection(`rota_${departmentId}`).updateMany(
    {
      $expr: {
        $and: [
          { $gte: ['$date', startDate] },
          { $lte: ['$date', endDate] },
          {
            $in: [{ $mod: [{ $add: [{ $dayOfWeek: '$date' }, 5] }, 7] }, daysOfWeek]
          }
        ]
      }
    },
    {
      $pull: Object.fromEntries(hours.map(hour => [`rota.${hour}`, userId]))
    }
  );

  return { modifiedCount: updateObj.modifiedCount * hours.length };
}

///////////
// USERS //
///////////

// GENERATORS //
function departmentUsersSearchQuery(departmentId) {
  return {
    [`roles.rota_${departmentId}`]: { $exists: true },
    telegram_id: { $ne: null }
  };
}

function userProjection(departmentId) {
  return {
    telegram_id: 1,
    telegram: 1,
    [`roles.rota_${departmentId}`]: 1,
    _id: 0
  };
}

// DATABASE FUNCITONS //
export async function getUser(userId) {
  const entry = await mongo_db.collection('users').findOne(
    { telegram_id: userId },
    {
      projection: {
        telegram_id: 1,
        telegram: 1,
        roles: 1,
        _id: 0
      }
    }
  );
  return entry;
}

export async function getUserRegion(userId) {
  const entry = await mongo_db
    .collection('users')
    .findOne({ telegram_id: userId }, { projection: { region: 1, _id: 0 } });

  return entry?.region ?? null;
}

export async function getUserCount(departmentId) {
  const query = departmentUsersSearchQuery(departmentId);
  const count = await mongo_db.collection('users').countDocuments(query);
  return count;
}

export async function getDepartmentUsers(departmentId) {
  const query = departmentUsersSearchQuery(departmentId);
  const projection = userProjection(departmentId);
  const cursor = mongo_db.collection('users').find(query, { projection });
  const entriesArray = await cursor.toArray();
  return entriesArray;
}

export async function getDepartmentUser(departmentId, userId) {
  const query = departmentUsersSearchQuery(departmentId);
  query.telegram_id = userId;
  const projection = userProjection(departmentId);
  return await mongo_db.collection('users').findOne(query, { projection });
}

export async function addUserPermission(departmentId, username, nick, color) {
  const projection = userProjection(departmentId);
  const entry = await mongo_db.collection('users').findOneAndUpdate(
    { telegram: username },
    {
      $set: {
        [`roles.rota_${departmentId}`]: {
          nick: nick,
          c: color
        }
      }
    },
    {
      projection: projection,
      returnDocument: 'after'
    }
  );

  return entry;
}

export async function removeUserPermission(departmentId, userId) {
  const updateObj = await mongo_db
    .collection('users')
    .updateOne({ telegram_id: userId }, { $unset: { [`roles.rota_${departmentId}`]: null } });
  return updateObj;
}

export async function updateUser({ departmentId, userId, nick, color } = {}) {
  const projection = userProjection(departmentId);
  const path = `roles.rota_${departmentId}`;

  const updates = {};
  if (nick !== undefined) updates[`${path}.nick`] = nick;
  if (color !== undefined) updates[`${path}.c`] = color;

  const entry = await mongo_db.collection('users').findOneAndUpdate(
    { telegram_id: userId },
    {
      $set: updates
    },
    {
      projection,
      returnDocument: 'after'
    }
  );
  return entry;
}

///////////
// STATS //
///////////
export async function getDateRangeStats(departmentId, userIds, dateRange) {
  const pipeline = [
    {
      $match: {
        $and: [{ date: { $gte: dateRange[0] } }, { date: { $lte: dateRange[1] } }]
      }
    },
    { $unwind: { path: '$rota' } },
    { $unwind: { path: '$rota' } },
    { $match: { rota: { $in: userIds } } },
    { $group: { _id: '$rota', count: { $sum: 1 } } }
  ];

  const pipelineOutput = await mongo_db
    .collection(`rota_${departmentId}`)
    .aggregate(pipeline)
    .toArray();
  return pipelineOutput;
}

export async function getCumulativeStats(departmentId, userId, dateRanges) {
  const facets = {};

  dateRanges.forEach((dateRange, idx) => {
    facets[`range_${idx}`] = [
      {
        $match: {
          $and: [{ date: { $gte: dateRange[0] } }, { date: { $lte: dateRange[1] } }]
        }
      },
      { $unwind: { path: '$rota' } },
      { $unwind: { path: '$rota' } },
      { $match: { rota: userId } },
      { $group: { _id: '$date', dailyCount: { $sum: 1 } } },
      { $sort: { _id: 1 } },
      {
        $setWindowFields: {
          sortBy: { _id: 1 },
          output: {
            count: {
              $sum: '$dailyCount',
              window: { documents: ['unbounded', 'current'] }
            }
          }
        }
      },
      { $project: { date: '$_id', count: 1, _id: 0 } }
    ];
  });

  const pipeline = [{ $facet: facets }];
  const pipelineOutput = await mongo_db
    .collection(`rota_${departmentId}`)
    .aggregate(pipeline)
    .toArray();
  return pipelineOutput[0];
}

export async function getEmptyDuties(departmentId, dateRanges) {
  const facets = {};

  dateRanges.forEach((dateRange, idx) => {
    facets[`range_${idx}`] = [
      {
        $match: {
          $and: [{ date: { $gte: dateRange[0] } }, { date: { $lte: dateRange[1] } }]
        }
      },
      { $unwind: { path: '$rota' } },
      { $match: { rota: [] } },
      { $group: { _id: '$rota', count: { $sum: 1 } } },
      { $project: { _id: 0 } }
    ];
  });

  const pipeline = [{ $facet: facets }];
  const pipelineOutput = await mongo_db
    .collection(`rota_${departmentId}`)
    .aggregate(pipeline)
    .toArray();
  return pipelineOutput[0];
}

export async function getTakenDuties(departmentId, dateRanges) {
  const facets = {};

  dateRanges.forEach((dateRange, idx) => {
    facets[`range_${idx}`] = [
      {
        $match: {
          $and: [{ date: { $gte: dateRange[0] } }, { date: { $lte: dateRange[1] } }]
        }
      },
      { $unwind: { path: '$rota', preserveNullAndEmptyArrays: false } },
      { $unwind: { path: '$rota', preserveNullAndEmptyArrays: false } },
      { $count: 'count' }
    ];
  });

  const pipeline = [{ $facet: facets }];
  const pipelineOutput = await mongo_db
    .collection(`rota_${departmentId}`)
    .aggregate(pipeline)
    .toArray();
  return pipelineOutput[0];
}

export async function getUniqueUsers(departmentId, dateRanges) {
  const facets = {};

  dateRanges.forEach((dateRange, idx) => {
    facets[`range_${idx}`] = [
      {
        $match: {
          $and: [{ date: { $gte: dateRange[0] } }, { date: { $lte: dateRange[1] } }]
        }
      },
      { $unwind: { path: '$rota', preserveNullAndEmptyArrays: false } },
      { $unwind: { path: '$rota', preserveNullAndEmptyArrays: false } },
      { $group: { _id: '$rota' } },
      { $count: 'count' }
    ];
  });

  const pipeline = [{ $facet: facets }];
  const pipelineOutput = await mongo_db
    .collection(`rota_${departmentId}`)
    .aggregate(pipeline)
    .toArray();
  return pipelineOutput[0];
}

export async function logUsageStatistics(entry) {
  const insertedEntry = await mongo_db.collection('usageStatistics').insertOne(entry);
  return insertedEntry;
}

export default {
  initializeMongoDB,
  // DEPARTMENT
  getDepartments,
  getDepartmentById,
  // ROTA
  getRota,
  getRotaMultiple,
  getUserDuties,
  addUserToRota,
  addUserToRotaMulti,
  removeUserFromRota,
  removeUserFromRotaMulti,
  // USERS
  getUser,
  getUserRegion,
  getUserCount,
  getDepartmentUsers,
  getDepartmentUser,
  addUserPermission,
  removeUserPermission,
  updateUser,
  // STATS
  getDateRangeStats,
  getCumulativeStats,
  getEmptyDuties,
  getTakenDuties,
  getUniqueUsers,
  logUsageStatistics
};
