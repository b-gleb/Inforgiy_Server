import cache, { longTTL } from './cache.js';

export default function makeCoverters(database) {
  /**
    Converts userId into username. Checks cache values first
  */
  const convertUserId = async (departmentId, userId) => {
    const cacheKey = `get.user.${departmentId}.${userId}`;
    let userObj = cache.get(cacheKey);

    if (userObj === undefined) {
      const userEntry = await database.getUser(userId);

      if (userEntry !== null) {
        userObj = {
          id: userEntry.telegram_id,
          username: userEntry.telegram,
          nick: userEntry?.roles[`rota_${departmentId}`]?.nick ?? userEntry.telegram,
          color: userEntry?.roles[`rota_${departmentId}`]?.c ?? null
        };
        cache.set(cacheKey, userObj, longTTL);
      }
    }

    return userObj;
  };

  /**
    Converts rota from DB by adding hour ranges and converting userIds into usernames
  */
  const convertListRota = async (departmentId, data) => {
    // Build the labels and per-hour userId lists up front (synchronous)
    const hours = Array.from({ length: 24 }, (_, index) => {
      const startHour = String(index).padStart(2, '0');
      const endHour = String(index + 1).padStart(2, '0');
      return {
        label: `${startHour}:00-${endHour}:00`,
        userIds: data?.[index] ?? []
      };
    });

    // Flatten all userIds across all hours into one array of conversion promises
    const allConversions = await Promise.all(
      hours.flatMap(({ userIds }) => userIds.map(userId => convertUserId(departmentId, userId)))
    );

    // Walk through the flattened results, slicing them back out per hour
    let cursor = 0;
    const result = hours.map(({ label, userIds }) => {
      const users = allConversions.slice(cursor, cursor + userIds.length);
      cursor += userIds.length;
      return { users, label };
    });

    return result;
  };

  return {
    convertUserId,
    convertListRota
  };
}
