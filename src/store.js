'use strict';

const { randomUUID } = require('node:crypto');

/**
 * In-memory task store.
 *
 * Deliberately simple: this project demonstrates containerisation,
 * orchestration and CI/CD, not database design. Swapping this module for a
 * DynamoDB / RDS-backed implementation is the documented next step (see
 * README "Roadmap"). Data does not survive a restart.
 */
class TaskStore {
  constructor() {
    this.tasks = new Map();
  }

  create({ title, description = '', status = 'todo' }) {
    const now = new Date().toISOString();
    const task = {
      id: randomUUID(),
      title,
      description,
      status,
      createdAt: now,
      updatedAt: now,
    };
    this.tasks.set(task.id, task);
    return task;
  }

  list(status) {
    const all = [...this.tasks.values()];
    return status ? all.filter((t) => t.status === status) : all;
  }

  get(id) {
    return this.tasks.get(id) || null;
  }

  update(id, patch) {
    const task = this.tasks.get(id);
    if (!task) return null;
    Object.assign(task, patch, { updatedAt: new Date().toISOString() });
    return task;
  }

  remove(id) {
    return this.tasks.delete(id);
  }
}

module.exports = { TaskStore };
