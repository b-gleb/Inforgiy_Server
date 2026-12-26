import { departmentId } from './department.schema.js';
import { color, nick, userId, username } from './departmentMember.schema.js';

export const userDetail = {
  type: 'object',
  properties: {
    id: userId,
    username,
    departments: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          department: departmentId,
          nick,
          color,
          isAdmin: {
            type: 'boolean',
            description: 'Indicates if user has admin access in the department'
          }
        },
        required: ['department', 'nick', 'color', 'isAdmin'],
        additionalProperties: false
      }
    }
  },
  required: ['id', 'username', 'departments'],
  additionalProperties: false
};
