'use strict';

const express = require('express');
const { TaskStore } = require('./store');

const VALID_STATUSES = ['todo', 'in-progress', 'done'];

function validateTask(body, { partial = false } = {}) {
  const errors = [];
  if (!body || typeof body !== 'object') return ['request body must be a JSON object'];

  if (!partial || body.title !== undefined) {
    if (typeof body.title !== 'string' || body.title.trim() === '') {
      errors.push('title is required and must be a non-empty string');
    } else if (body.title.length > 200) {
      errors.push('title must be 200 characters or fewer');
    }
  }
  if (body.description !== undefined && typeof body.description !== 'string') {
    errors.push('description must be a string');
  }
  if (body.status !== undefined && !VALID_STATUSES.includes(body.status)) {
    errors.push(`status must be one of: ${VALID_STATUSES.join(', ')}`);
  }
  return errors;
}

function createApp(store = new TaskStore()) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  // Liveness: process is up. Used by the Kubernetes liveness probe.
  app.get('/health', (req, res) => {
    res.json({ status: 'ok', uptimeSeconds: Math.round(process.uptime()) });
  });

  // Readiness: app is accepting traffic. Used by the Kubernetes readiness probe.
  app.get('/ready', (req, res) => {
    res.json({ status: 'ready' });
  });

  app.post('/tasks', (req, res) => {
    const errors = validateTask(req.body);
    if (errors.length) return res.status(400).json({ errors });
    const task = store.create({
      title: req.body.title.trim(),
      description: req.body.description || '',
      status: req.body.status || 'todo',
    });
    return res.status(201).json(task);
  });

  app.get('/tasks', (req, res) => {
    const { status } = req.query;
    if (status !== undefined && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({ errors: [`status must be one of: ${VALID_STATUSES.join(', ')}`] });
    }
    return res.json({ tasks: store.list(status) });
  });

  app.get('/tasks/:id', (req, res) => {
    const task = store.get(req.params.id);
    if (!task) return res.status(404).json({ errors: ['task not found'] });
    return res.json(task);
  });

  app.patch('/tasks/:id', (req, res) => {
    const errors = validateTask(req.body, { partial: true });
    if (errors.length) return res.status(400).json({ errors });
    const patch = {};
    for (const field of ['title', 'description', 'status']) {
      if (req.body[field] !== undefined) patch[field] = req.body[field];
    }
    if (patch.title) patch.title = patch.title.trim();
    const task = store.update(req.params.id, patch);
    if (!task) return res.status(404).json({ errors: ['task not found'] });
    return res.json(task);
  });

  app.delete('/tasks/:id', (req, res) => {
    if (!store.remove(req.params.id)) {
      return res.status(404).json({ errors: ['task not found'] });
    }
    return res.status(204).send();
  });

  app.use((req, res) => res.status(404).json({ errors: ['route not found'] }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ errors: ['invalid JSON body'] });
    }
    return res.status(500).json({ errors: ['internal server error'] });
  });

  return app;
}

module.exports = { createApp, VALID_STATUSES };
