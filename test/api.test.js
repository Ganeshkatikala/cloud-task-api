'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');

let server;
let base;

before(async () => {
  server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

async function call(method, path, body) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

test('GET /health returns ok', async () => {
  const { status, json } = await call('GET', '/health');
  assert.equal(status, 200);
  assert.equal(json.status, 'ok');
});

test('GET /ready returns ready', async () => {
  const { status, json } = await call('GET', '/ready');
  assert.equal(status, 200);
  assert.equal(json.status, 'ready');
});

test('full CRUD lifecycle', async () => {
  const created = await call('POST', '/tasks', { title: 'Deploy to EC2', description: 'demo' });
  assert.equal(created.status, 201);
  assert.equal(created.json.status, 'todo');
  const id = created.json.id;

  const fetched = await call('GET', `/tasks/${id}`);
  assert.equal(fetched.status, 200);
  assert.equal(fetched.json.title, 'Deploy to EC2');

  const updated = await call('PATCH', `/tasks/${id}`, { status: 'done' });
  assert.equal(updated.status, 200);
  assert.equal(updated.json.status, 'done');

  const list = await call('GET', '/tasks?status=done');
  assert.equal(list.status, 200);
  assert.ok(list.json.tasks.some((t) => t.id === id));

  const removed = await call('DELETE', `/tasks/${id}`);
  assert.equal(removed.status, 204);

  const gone = await call('GET', `/tasks/${id}`);
  assert.equal(gone.status, 404);
});

test('POST /tasks rejects a missing title', async () => {
  const { status, json } = await call('POST', '/tasks', { description: 'no title' });
  assert.equal(status, 400);
  assert.ok(json.errors.length > 0);
});

test('POST /tasks rejects an invalid status', async () => {
  const { status } = await call('POST', '/tasks', { title: 'x', status: 'banana' });
  assert.equal(status, 400);
});

test('GET /tasks rejects an invalid status filter', async () => {
  const { status } = await call('GET', '/tasks?status=banana');
  assert.equal(status, 400);
});

test('unknown task and unknown route return 404', async () => {
  assert.equal((await call('GET', '/tasks/does-not-exist')).status, 404);
  assert.equal((await call('GET', '/nope')).status, 404);
  assert.equal((await call('DELETE', '/tasks/does-not-exist')).status, 404);
});
