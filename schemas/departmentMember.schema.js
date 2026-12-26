export const userId = {
  type: 'integer',
  description: 'Unique identifier of the user on Telegram',
  format: 'int64',
  minimum: 0,
  examples: [123456789]
};

export const username = {
  type: 'string',
  pattern: '^@\\S+$',
  description: 'Username on Telegram',
  examples: ['@b_gleb']
};

export const nick = {
  type: 'string',
  description: "User's short name or callsign. Used as a display name in the rota",
  examples: ['Глеб']
};

export const color = {
  type: 'integer',
  description: "Integer code for user's display colour",
  minimum: 0,
  maximum: 6,
  examples: [6]
};

export const departmentMember = {
  type: 'object',
  required: ['id', 'username', 'nick', 'color'],
  additionalProperties: false,
  properties: {
    id: userId,
    username,
    nick,
    color
  }
};

export const newDepartmentMember = {
  type: 'object',
  required: ['username', 'nick', 'color'],
  additionalProperties: false,
  properties: {
    username,
    nick,
    color
  }
};

export const patchDepartmentMember = {
  type: 'object',
  minProperties: 1,
  additionalProperties: false,
  properties: {
    color,
    nick
  }
};
