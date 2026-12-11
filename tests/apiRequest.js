import request from 'supertest';

export const createApiRequest = (app, defaults) => {
  const { method, url, headers = {}, body } = defaults;

  return (overrides = {}) => {
    const requestMethod = overrides.method ?? method;
    const requestUrl = overrides.url ?? url;
    const requestHeaders = Object.hasOwn(overrides, 'headers')
      ? overrides.headers
      : headers;
    const requestBody = Object.hasOwn(overrides, 'body') ? overrides.body : body;

    let apiRequest = request(app)[requestMethod.toLowerCase()](requestUrl);

    for (const [name, value] of Object.entries(requestHeaders)) {
      apiRequest = apiRequest.set(name, value);
    }

    if (requestBody !== undefined) {
      apiRequest = apiRequest.send(requestBody);
    }

    return apiRequest;
  };
};
