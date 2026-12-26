/*
File used to build swagger documentation
*/
import fs from 'node:fs';
import YAML from 'yaml';
import { bulkAssignRequest, bulkResponse, bulkUnassignRequest } from '../schemas/bulk.schema.js';
import { dateRangeSchema } from '../schemas/dateRange.schema.js';
import { dateRangeStatisticValueSchema } from '../schemas/dateStatistic.schema.js';
import { departmentId, departmentSchema } from '../schemas/department.schema.js';
import {
  departmentMember,
  newDepartmentMember,
  patchDepartmentMember,
  userId
} from '../schemas/departmentMember.schema.js';
import { jwtResponseSchema } from '../schemas/jwtResponse.schema.js';
import { rotaSchema } from '../schemas/rota.schema.js';
import { userDetail } from '../schemas/userDetail.schema.js';
import { userDutiesSchema } from '../schemas/userDuties.schema.js';

export async function buildOpenApiDoc() {
  return {
    openapi: '3.1.1',
    info: {
      title: 'Inforgiy Web (server)',
      description: 'Inforgiy Server API documentation.',
      version: '3.2.0'
    },
    servers: [
      {
        url: 'http://localhost:5000/api/'
      },
      {
        url: 'https://inforgiy-server.fly.dev/api/'
      }
    ],
    paths: {
      '/ping': {
        get: {
          summary: 'Ping server',
          description: 'Returns a simple pong response to verify the API is running.',
          responses: {
            200: {
              description: 'A pong response',
              content: {
                'text/plain': {
                  schema: {
                    type: 'string',
                    example: 'pong'
                  }
                }
              }
            }
          }
        }
      },
      '/auth/telegram-webapp': {
        post: {
          summary: 'Authenticate Telegram WebApp user and issue JWT',
          description:
            'Validates initDataUnsafe and issues a signed JWT if user has access to rota.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['initDataUnsafe'],
                  properties: {
                    initDataUnsafe: {
                      $ref: '#/components/schemas/WebAppInitData'
                    }
                  }
                }
              }
            }
          },
          responses: {
            200: {
              description: 'Authentication successful',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/jwtResponse' }
                }
              }
            },
            400: {
              description: 'Bad Request - Invalid input data.'
            },
            401: {
              description: 'Unauthorized - Unable to verify hash.'
            },
            403: {
              description: 'Forbidden - User does not have any rota roles.'
            },
            404: {
              description: 'Not Found - User does not exist.'
            }
          }
        }
      },
      '/departments': {
        get: {
          tags: ['Departments'],
          summary: 'Get all departments',
          description: 'Gets information about all departments.',
          responses: {
            200: {
              description: 'Departments retrieved successfully',
              content: {
                'application/json': {
                  schema: {
                    type: 'array',
                    items: {
                      $ref: '#/components/schemas/department'
                    }
                  }
                }
              }
            }
          }
        }
      },
      '/departments/{departmentId}': {
        get: {
          tags: ['Departments'],
          summary: 'Get department by id',
          description: 'Retrieves a department by its unique id.',
          parameters: [
            {
              name: 'departmentId',
              in: 'path',
              required: true,
              description: 'Unique department id',
              schema: departmentId
            }
          ],
          responses: {
            200: {
              description: 'Department retrieved successfully',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/department'
                  }
                }
              }
            },
            404: {
              description: 'Not Found - Department with such id does not exist'
            }
          }
        }
      },
      '/departments/{departmentId}/rota': {
        get: {
          tags: ['Rota'],
          summary: 'Rota for a date range',
          description:
            'Returns all duties for a date range of up to 31 days within the department. Both startDate and endDate are inclusive.',
          parameters: [
            {
              name: 'departmentId',
              in: 'path',
              description: 'Unique department id',
              required: true,
              schema: departmentId
            },
            {
              name: 'startDate',
              in: 'query',
              description: 'Starting date for the search (inclusive)',
              required: true,
              schema: {
                type: 'string',
                format: 'date',
                examples: ['2026-01-01']
              }
            },
            {
              name: 'endDate',
              in: 'query',
              description: 'Last date for the search (inclusive)',
              required: true,
              schema: {
                type: 'string',
                format: 'date',
                examples: ['2026-01-07']
              }
            }
          ],
          responses: {
            200: {
              description:
                'Returns rota information for each day within the specified date range. Days without any duties are included if applicable to the rota response structure. If no rota information exists within the specified range, an empty array is returned.',
              content: {
                'application/json': {
                  schema: {
                    type: 'array',
                    items: {
                      $ref: '#/components/schemas/rota'
                    }
                  }
                }
              }
            },
            400: {
              description: 'Bad Request - Invalid input data.'
            }
          }
        }
      },
      '/departments/{departmentId}/rota/{date}': {
        get: {
          tags: ['Rota'],
          summary: 'Rota for the day',
          description: 'Returns all duties the specified date in the department',
          parameters: [
            {
              name: 'departmentId',
              in: 'path',
              description: 'Unique department id',
              required: true,
              schema: departmentId
            },
            {
              name: 'date',
              in: 'path',
              description: 'Date for which to return the rota',
              required: true,
              schema: {
                type: 'string',
                format: 'date'
              }
            }
          ],
          responses: {
            200: {
              description: 'Returns rota information.',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/rota'
                  }
                }
              }
            },
            400: {
              description: 'Bad Request - Invalid input data.'
            },
            404: {
              description: 'Not Found - Date does not exist.'
            }
          }
        }
      },
      '/departments/{departmentId}/users/{userId}/rota': {
        get: {
          tags: ['Rota'],
          summary: 'Returns users duties',
          description: 'Returns user duties for the specified department within provided dates',
          parameters: [
            {
              name: 'departmentId',
              in: 'path',
              description: 'Unique department id',
              required: true,
              schema: departmentId
            },
            {
              name: 'userId',
              in: 'path',
              description: 'Unique identifier on Telegram',
              required: true,
              schema: {
                type: 'integer'
              }
            },
            {
              name: 'startDate',
              in: 'query',
              description: 'Starting date for the search (inclusive)',
              required: true,
              schema: {
                type: 'string',
                format: 'date'
              }
            },
            {
              name: 'endDate',
              in: 'query',
              description: 'Last date for the search (inclusive)',
              required: true,
              schema: {
                type: 'string',
                format: 'date'
              }
            }
          ],
          responses: {
            200: {
              description:
                'For each day a user is on duty within the range returns an array of JSON objects. \n\nIf the search produced no results (userId does not exist or no duties in the specified range) an empty array is returned.',
              content: {
                'application/json': {
                  schema: userDutiesSchema
                }
              }
            },
            400: {
              description: 'Bad Request - Invalid input data.'
            }
          }
        }
      },
      '/departments/{departmentId}/rota/{date}/{timeSlot}/{userId}': {
        put: {
          tags: ['Rota'],
          summary: 'Assign user to rota',
          description: 'Assign the user to the selected date and time within the chosen department',
          parameters: [
            {
              name: 'departmentId',
              in: 'path',
              description: 'Unique department id',
              required: true,
              schema: departmentId
            },
            {
              name: 'date',
              in: 'path',
              description: 'Date for which to return the rota',
              required: true,
              schema: {
                type: 'string',
                format: 'date',
                examples: ['2026-01-01']
              }
            },
            {
              name: 'timeSlot',
              in: 'path',
              description: 'Identifier of the time slot within a day',
              required: true,
              schema: {
                type: 'integer'
              }
            },
            {
              name: 'userId',
              in: 'path',
              description: 'Unique identifier on Telegram',
              required: true,
              schema: {
                type: 'integer'
              }
            }
          ],
          responses: {
            200: {
              description: 'Returns full rota information for the updated day',
              headers: {
                'Content-Location': {
                  description: 'Returns full rota information for the updated day',
                  schema: {
                    type: 'string',
                    format: 'uri-reference',
                    example: '/departments/{departmentId}/rota/{date}'
                  }
                }
              },
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/rota' }
                }
              }
            },
            400: {
              description: 'Bad Request - Invalid input data.'
            },
            401: {
              description: 'Unauthorized - Unable to verify hash.'
            },
            403: {
              description: 'Forbidden - User is not authorized to perform this action.'
            },
            404: {
              description: 'Not Found - Date or user to add is not found.'
            }
          },
          security: [{ bearerAuth: [] }]
        },
        delete: {
          tags: ['Rota'],
          summary: 'Unassign user from rota',
          description:
            'Unassign the user to the selected date and time within the chosen department',
          parameters: [
            {
              name: 'departmentId',
              in: 'path',
              description: 'Unique department id',
              required: true,
              schema: departmentId
            },
            {
              name: 'date',
              in: 'path',
              description: 'Date for which to return the rota',
              required: true,
              schema: {
                type: 'string',
                format: 'date'
              }
            },
            {
              name: 'timeSlot',
              in: 'path',
              description: 'Identifier of the time slot within a day',
              required: true,
              schema: {
                type: 'integer'
              }
            },
            {
              name: 'userId',
              in: 'path',
              description: 'Unique identifier on Telegram',
              required: true,
              schema: {
                type: 'integer'
              }
            }
          ],
          responses: {
            200: {
              description: 'Returns full rota information for the updated day',
              headers: {
                'Content-Location': {
                  description: 'Returns full rota information for the updated day',
                  schema: {
                    type: 'string',
                    format: 'uri-reference',
                    example: '/departments/{departmentId}/rota/{date}'
                  }
                }
              },
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/rota' }
                }
              }
            },
            400: {
              description: 'Bad Request - Invalid input data.'
            },
            401: {
              description: 'Unauthorized - Unable to verify hash.'
            },
            403: {
              description: 'Forbidden - User is not authorized to perform this action.'
            },
            404: {
              description: 'Not Found - Date or user to add is not found.'
            }
          },
          security: [{ bearerAuth: [] }]
        }
      },
      '/departments/{departmentId}/rota/bulk/assign': {
        post: {
          tags: ['Rota'],
          summary: 'Add user to rota over a range of dates',
          description:
            'Add the same user to the rota for the same time slot across a range of dates. You can choose whether to add the user only into empty slots or to override existing assignments regardless of slot occupancy.',
          parameters: [
            {
              name: 'departmentId',
              in: 'path',
              description: 'Unique department id',
              required: true,
              schema: departmentId
            }
          ],
          requestBody: {
            content: {
              'application/json': {
                schema: bulkAssignRequest
              }
            },
            required: true
          },
          responses: {
            200: {
              description: 'Rota updated successfully.',
              content: {
                'application/json': {
                  schema: bulkResponse
                }
              }
            },
            400: {
              description: 'Bad Request - Invalid input data.'
            },
            401: {
              description: 'Unauthorized - Unable to verify hash.'
            },
            403: {
              description: 'Forbidden - User is not authorized to perform this action.'
            },
            404: {
              description: 'Not Found - User does not exist.'
            }
          },
          security: [{ bearerAuth: [] }]
        }
      },
      '/departments/{departmentId}/rota/bulk/unassign': {
        post: {
          tags: ['Rota'],
          summary: 'Remove user from rota over a range of dates',
          description:
            'Remove the same user from rota for the same time slot across a range of dates.',
          parameters: [
            {
              name: 'departmentId',
              in: 'path',
              description: 'Unique department id',
              required: true,
              schema: departmentId
            }
          ],
          requestBody: {
            content: {
              'application/json': {
                schema: bulkUnassignRequest
              }
            },
            required: true
          },
          responses: {
            200: {
              description: 'Rota updated successfully.',
              content: {
                'application/json': {
                  schema: bulkResponse
                }
              }
            },
            400: {
              description: 'Bad Request - Invalid input data.'
            },
            401: {
              description: 'Unauthorized - Unable to verify hash.'
            },
            403: {
              description: 'Forbidden - User is not authorized to perform this action.'
            }
          },
          security: [{ bearerAuth: [] }]
        }
      },
      '/users/{userId}': {
        get: {
          tags: ['Users'],
          summary: 'Find user by identifier',
          description: 'Returns a single user and all of their permissions across departments',
          parameters: [
            {
              name: 'userId',
              in: 'path',
              description: 'Unique identifier on Telegram',
              required: true,
              schema: {
                type: 'integer'
              }
            }
          ],
          responses: {
            200: {
              description: 'Successful operation',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/userDetail'
                  }
                }
              }
            },
            400: {
              description: 'Bad Request - Invalid input data.'
            },
            401: {
              description: 'Unauthorized - Invalid or expired token.'
            },
            403: {
              description: 'Forbidden - User is not allowed to view this information.'
            },
            404: {
              description: 'Not Found - User does not exist.'
            }
          },
          security: [{ bearerAuth: [] }]
        }
      },
      '/departments/{departmentId}/users': {
        get: {
          tags: ['Users'],
          summary: 'Returns users associated with the department',
          description: 'Returns all users associated with the specified department',
          parameters: [
            {
              name: 'departmentId',
              in: 'path',
              description: 'Unique department id',
              required: true,
              schema: departmentId
            }
          ],
          responses: {
            200: {
              description: 'Returns all users associated with the specified department',
              content: {
                'application/json': {
                  schema: {
                    type: 'array',
                    items: {
                      $ref: '#/components/schemas/departmentMember'
                    }
                  }
                }
              }
            },
            400: {
              description: 'Bad Request - Invalid input data.'
            },
            401: {
              description: 'Unauthorized - Invalid or expired token'
            }
          },
          security: [{ bearerAuth: [] }]
        },
        post: {
          tags: ['Users'],
          summary: 'Grants user access to rota',
          description: `Grants user access to rota for the selected department, based on the provided telegram username. 
            The user must start the Telegram Bot before this opetation can be performed.`,
          parameters: [
            {
              name: 'departmentId',
              in: 'path',
              description: 'Unique department id',
              required: true,
              schema: departmentId
            }
          ],
          requestBody: {
            content: {
              'application/json': {
                schema: newDepartmentMember
              }
            }
          },
          responses: {
            200: {
              description: 'User role updated successfully.',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/departmentMember'
                  }
                }
              }
            },
            400: {
              description: 'Bad Request - Invalid input data.'
            },
            401: {
              description: 'Unauthorized - Invalid or expired token'
            },
            403: {
              description: 'Forbidden - User is not authorized to perform this action.'
            },
            404: {
              description: 'Not Found - User does not exist.'
            }
          },
          security: [{ bearerAuth: [] }]
        }
      },
      '/departments/{departmentId}/users/{userId}': {
        get: {
          tags: ['Users'],
          summary: 'Get single user information',
          description: 'Get information of a single within the department',
          parameters: [
            {
              name: 'departmentId',
              in: 'path',
              description: 'Unique department id',
              required: true,
              schema: departmentId
            },
            {
              name: 'userId',
              in: 'path',
              description: 'Unique user id',
              required: true,
              schema: userId
            }
          ],
          responses: {
            200: {
              description: 'Information about the user in the department',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/departmentMember'
                  }
                }
              }
            },
            400: {
              description: 'Bad Request - Invalid input data.'
            },
            401: {
              description: 'Unauthorized - Invalid or expired token'
            },
            404: {
              description: 'Not Found - User does not exist.'
            }
          },
          security: [{ bearerAuth: [] }]
        },
        patch: {
          tags: ['Users'],
          summary: 'Update information about a user',
          description: 'Updates information about the user in the selected department.',
          parameters: [
            {
              name: 'departmentId',
              in: 'path',
              description: 'Unique department id',
              required: true,
              schema: departmentId
            },
            {
              name: 'userId',
              in: 'path',
              description: 'Unique user id',
              required: true,
              schema: userId
            }
          ],
          requestBody: {
            content: {
              'application/json': {
                schema: patchDepartmentMember
              }
            },
            required: true
          },
          responses: {
            200: {
              description: 'User role updated successfully.',
              content: {
                'application/json': {
                  schema: {
                    $ref: '#/components/schemas/departmentMember'
                  }
                }
              }
            },
            400: {
              description: 'Bad Request - Invalid input data.'
            },
            401: {
              description: 'Unauthorized - Invalid or expired token'
            },
            403: {
              description: 'Forbidden - User is not authorized to perform this action.'
            },
            404: {
              description: 'Not Found - User does not exist.'
            }
          },
          security: [{ bearerAuth: [] }]
        },
        delete: {
          tags: ['Users'],
          summary: 'Remove access to rota',
          description: 'Removes user access to the rota for the selecged department.',
          parameters: [
            {
              name: 'departmentId',
              in: 'path',
              description: 'Unique department id',
              required: true,
              schema: departmentId
            },
            {
              name: 'userId',
              in: 'path',
              description: 'Unique user id',
              required: true,
              schema: userId
            }
          ],
          responses: {
            204: {
              description: 'User role removed successfully (no content)'
            },
            400: {
              description: 'Bad Request - Invalid input data.'
            },
            401: {
              description: 'Unauthorized - Invalid or expired token.'
            },
            403: {
              description: 'Forbidden - User is not authorized to perform this action.'
            },
            404: {
              description: 'Not Found - User does not exist.'
            }
          },
          security: [{ bearerAuth: [] }]
        }
      },
      '/departments/{departmentId}/statistics/time-series': {
        post: {
          tags: ['Statistics'],
          summary: 'Duty hours by user and period',
          description: 'Duty hours by user and period',
          parameters: [
            {
              name: 'departmentId',
              in: 'path',
              description: 'Unique department id',
              required: true,
              schema: departmentId
            }
          ],
          requestBody: {
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['userIds', 'dateRanges'],
                  properties: {
                    userIds: {
                      type: 'array',
                      minItems: 1,
                      items: {
                        type: 'integer',
                        format: 'int64',
                        description: 'The ID of the user to calculate the stats for',
                        example: 123456789
                      }
                    },
                    dateRanges: {
                      type: 'array',
                      description:
                        'An array of date ranges (inclusive) for which to calculate the statistics',
                      items: {
                        $ref: '#/components/schemas/dateRange'
                      }
                    }
                  }
                }
              }
            },
            required: true
          },
          responses: {
            200: {
              description: 'Array of statistics by user',
              content: {
                'application/json': {
                  schema: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        user: { $ref: '#/components/schemas/departmentMember' },
                        data: {
                          type: 'array',
                          items: { $ref: '#/components/schemas/dateRangeStatisticValue' }
                        }
                      }
                    }
                  },
                  example: [
                    {
                      user: {
                        id: 123,
                        username: '@Ulla',
                        nick: 'Ulla',
                        color: 1
                      },
                      data: [
                        {
                          dateRange: ['2025-01-01T00:00:00.000Z', '2025-01-31T00:00:00.000Z'],
                          count: 29
                        }
                      ]
                    }
                  ]
                }
              }
            },
            400: {
              description: 'Bad Request - Invalid input data.'
            },
            404: {
              description: 'Not Found - User does not exist.'
            }
          }
        }
      },
      '/departments/{departmentId}/statistics/cumulative': {
        post: {
          tags: ['Statistics'],
          summary: 'Cumulative sum of hours for user',
          description: 'Cumulative sum of hours within a date range',
          parameters: [
            {
              name: 'departmentId',
              in: 'path',
              description: 'Unique department id',
              required: true,
              schema: departmentId
            }
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['userId', 'dateRanges'],
                  properties: {
                    userId: {
                      type: 'integer',
                      format: 'int64',
                      description: 'The ID of the user to calculate the stats for',
                      example: 123456789
                    },
                    dateRanges: {
                      type: 'array',
                      description:
                        'An array of arrays of dates (inclusive) for which to calculate the statistics',
                      items: {
                        $ref: '#/components/schemas/dateRange'
                      }
                    }
                  }
                }
              }
            }
          },
          responses: {
            200: {
              description: 'JSON object with cumulative statistics',
              content: {
                'application/json': {
                  schema: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        userId: {
                          type: 'integer',
                          format: 'int64',
                          example: 123456789
                        },
                        dateRange: {
                          $ref: '#/components/schemas/dateRange'
                        },
                        data: {
                          type: 'array',
                          items: { $ref: '#/components/schemas/dateRangeStatisticValue' }
                        }
                      }
                    }
                  }
                }
              }
            },
            400: {
              description: 'Bad Request - Invalid input data.'
            }
          }
        }
      },
      '/departments/{departmentId}/statistics/empty-duties': {
        post: {
          tags: ['Statistics'],
          summary: 'Number of empty duty slots for a department',
          description: 'Number of unoccupied slots for a department across several date ranges',
          parameters: [
            {
              name: 'departmentId',
              in: 'path',
              description: 'Unique department id',
              required: true,
              schema: departmentId
            }
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['dateRanges'],
                  properties: {
                    dateRanges: {
                      type: 'array',
                      description:
                        'An array of arrays of dates (inclusive) for which to calculate the statistic',
                      items: {
                        $ref: '#/components/schemas/dateRange'
                      }
                    }
                  }
                }
              }
            }
          },
          responses: {
            200: {
              description: 'JSON object with empty duties statistics',
              content: {
                'application/json': {
                  schema: {
                    type: 'array',
                    items: {
                      $ref: '#/components/schemas/dateRangeStatisticValue'
                    }
                  }
                }
              }
            },
            400: {
              description: 'Bad Request - Invalid input data.'
            }
          }
        }
      },
      '/departments/{departmentId}/statistics/taken-duties': {
        post: {
          tags: ['Statistics'],
          summary: 'Number of taken duty-person slots',
          description: 'Number of duty-person slots for a department across several date ranges',
          parameters: [
            {
              name: 'departmentId',
              in: 'path',
              description: 'Unique department id',
              required: true,
              schema: departmentId
            }
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['dateRanges'],
                  properties: {
                    dateRanges: {
                      type: 'array',
                      description:
                        'An array of arrays of dates (inclusive) for which to calculate the statistic',
                      items: {
                        $ref: '#/components/schemas/dateRange'
                      }
                    }
                  }
                }
              }
            }
          },
          responses: {
            200: {
              description:
                'JSON object with the number of duty-person slots for the requested dateRanges',
              content: {
                'application/json': {
                  schema: {
                    type: 'array',
                    items: {
                      $ref: '#/components/schemas/dateRangeStatisticValue'
                    }
                  }
                }
              }
            },
            400: {
              description: 'Bad Request - Invalid input data.'
            }
          }
        }
      },
      '/departments/{departmentId}/statistics/unique-users': {
        post: {
          tags: ['Statistics'],
          summary: 'Number of unique users in rota',
          description: 'Number of unique users in rota across several date ranges',
          parameters: [
            {
              name: 'departmentId',
              in: 'path',
              description: 'Unique department id',
              required: true,
              schema: departmentId
            }
          ],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['dateRanges'],
                  properties: {
                    dateRanges: {
                      type: 'array',
                      description:
                        'An array of arrays of dates (inclusive) for which to calculate the statistic',
                      items: {
                        $ref: '#/components/schemas/dateRange'
                      }
                    }
                  }
                }
              }
            }
          },
          responses: {
            200: {
              description: 'JSON object with unique users statistics',
              content: {
                'application/json': {
                  schema: {
                    type: 'array',
                    items: {
                      $ref: '#/components/schemas/dateRangeStatisticValue'
                    }
                  }
                }
              }
            },
            400: {
              description: 'Bad Request - Invalid input data.'
            }
          }
        }
      }
    },
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'Paste the token returned from /auth/telegram-webapp'
        }
      },
      schemas: {
        department: departmentSchema,
        departmentMember: departmentMember,
        userDetail: userDetail,
        rota: rotaSchema,
        dateRange: dateRangeSchema,
        dateRangeStatisticValue: dateRangeStatisticValueSchema,
        jwtResponse: jwtResponseSchema,
        WebAppInitData: {
          type: 'object',
          required: ['auth_date', 'hash', 'signature'],
          properties: {
            query_id: {
              type: 'string',
              description:
                'A unique identifier for the Mini App session, required for sending messages via the [answerWebAppQuery](https://core.telegram.org/bots/api#answerwebappquery) method.'
            },
            user: {
              $ref: '#/components/schemas/WebAppUser',
              description: 'An object containing data about the current user.'
            },
            receiver: {
              $ref: '#/components/schemas/WebAppUser',
              description:
                'An object containing data about the chat partner of the current user in the chat where the bot was launched via the attachment menu. Returned only for private chats and only for Mini Apps launched via the attachment menu.'
            },
            chat: {
              type: 'object',
              description:
                'An object containing data about the chat where the bot was launched via the attachment menu. Returned for supergroups, channels and group chats – only for Mini Apps launched via the attachment menu.',
              example: 'WebAppChat'
            },
            chat_type: {
              type: 'string',
              description:
                'Type of the chat from which the Mini App was opened. Can be either “sender” for a private chat with the user opening the link, “private”, “group”, “supergroup”, or “channel”. Returned only for Mini Apps launched from direct links.',
              example: 'private',
              enum: ['sender', 'private', 'group', 'supergroup', 'channel']
            },
            chat_instance: {
              type: 'string',
              description:
                'Global identifier, uniquely corresponding to the chat from which the Mini App was opened. Returned only for Mini Apps launched from a direct link.',
              example: '3682667635294298985'
            },
            start_param: {
              type: 'string',
              description:
                'The value of the startattach parameter, passed via link. Only returned for Mini Apps when launched from the attachment menu via link.\n\nThe value of the `start_param` parameter will also be passed in the GET-parameter `tgWebAppStartParam`, so the Mini App can load the correct interface right away.'
            },
            can_send_after: {
              type: 'integer',
              description:
                'Time in seconds, after which a message can be sent via the [answerWebAppQuery](https://core.telegram.org/bots/api#answerwebappquery) method.'
            },
            auth_date: {
              type: 'integer',
              description: 'Unix time when the form was opened.',
              example: 1734382707
            },
            hash: {
              type: 'string',
              description:
                'A hash of all passed parameters, which the bot server can use to [check their validity](https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app).'
            },
            signature: {
              type: 'string',
              description:
                'A signature of all passed parameters (except hash), which the third party can use to [check their validity](https://core.telegram.org/bots/webapps#validating-data-for-third-party-use).'
            }
          }
        },
        WebAppUser: {
          type: 'object',
          required: ['id', 'first_name'],
          properties: {
            id: {
              type: 'integer',
              format: 'int64',
              example: 431489551
            },
            is_bot: {
              type: 'boolean',
              description:
                'True, if this user is a bot. Returns in the [receiver](https://core.telegram.org/bots/webapps#webappinitdata) field only.',
              example: null
            },
            first_name: {
              type: 'string',
              description: 'First name of the user or bot.',
              example: 'Gleb'
            },
            last_name: {
              type: 'string',
              description: 'Last name of the user or bot.',
              example: ''
            },
            username: {
              type: 'string',
              description: 'Username of the user or bot.',
              example: 'b_gleb'
            },
            language_code: {
              type: 'string',
              description:
                "[IETF language tag](https://en.wikipedia.org/wiki/IETF_language_tag) of the user's language. Returns in user field only.",
              example: 'en'
            },
            is_premium: {
              type: 'boolean',
              description: 'True, if this user is a Telegram Premium user. Otherwise not returned',
              example: true
            },
            added_to_attachment_menu: {
              type: 'boolean',
              description:
                'True, if this user added the bot to the attachment menu. Otherwise not returned',
              example: null
            },
            allows_write_to_pm: {
              type: 'boolean',
              description:
                'True, if this user allowed the bot to message them. Otherwise not returned',
              example: true
            },
            photo_url: {
              type: 'string',
              format: 'url',
              description:
                'URL of the user’s profile photo. The photo can be in .jpeg or .svg formats.',
              example: 'https://t.me/i/userpic/320/f9lMcAEZ9LLk5VrnMlRoKpflnsKzXyvf3TG6wXthun8.svg'
            }
          }
        }
      }
    }
  };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const doc = await buildOpenApiDoc();
  fs.writeFileSync('docs/api.yaml', YAML.stringify(doc));
}
