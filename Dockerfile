# syntax = docker/dockerfile:1

ARG NODE_VERSION=26.15
FROM node:${NODE_VERSION}-alpine AS base

LABEL fly_launch_runtime="Node.js"

WORKDIR /app

ENV NODE_ENV="production"

# Throw-away build stage to reduce size of final image
FROM base AS build

# Install packages needed to build native node modules
RUN apk add --no-cache build-base pkgconf python3

# Install node modules
COPY package-lock.json package.json ./
RUN npm ci --omit=dev

# Copy application code
COPY . .

# Final stage for app image
FROM base

# Copy built application
COPY --from=build /app /app

# Run as the unprivileged user included in the official Node images
USER node

EXPOSE 8080
CMD [ "npm", "run", "start" ]
