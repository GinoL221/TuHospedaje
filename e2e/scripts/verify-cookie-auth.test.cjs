'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const util = require('node:util');

// Execute the real spec callbacks with a synthetic browser and assertion reporter.
async function runSpec(failure) {
  const cases = [];
  let options;
  const fakeTest = (name, fn) => cases.push({ name, fn });
  fakeTest.describe = (_name, fn) => fn();
  fakeTest.use = value => { options = value; };
  let afterEach;
  fakeTest.afterEach = fn => { afterEach = fn; };
  const expect = (actual, message) => {
    const check = (ok, expected) => {
      if (!ok) throw new Error(`${message || 'expect'}: ${util.inspect(actual)} expected ${expected}`);
    };
    return {
      toBe: expected => check(actual === expected, util.inspect(expected)),
      toBeTruthy: () => check(Boolean(actual), 'truthy'),
      toBeGreaterThan: expected => check(actual > expected, `> ${expected}`),
      toBeVisible: async () => check(true, 'visible'),
      toBeEditable: async () => check(true, 'editable'),
      not: { toHaveProperty: key => check(!(key in actual), `no property ${key}`) },
    };
  };
  const originalLoad = Module._load;
  const oldPassword = process.env.TEST_ADMIN_PASSWORD;
  const logs = [];
  const fillArguments = [];
  const passwordEntries = [];
  const csrfRequests = [];
  const oldLog = console.log;
  process.env.TEST_ADMIN_PASSWORD = 'synthetic-password';
  console.log = (...args) => logs.push(util.format(...args));
  try {
    Module._load = function (request, ...args) {
      if (request === '@playwright/test') return { test: fakeTest, expect };
      return originalLoad.call(this, request, ...args);
    };
    const spec = require.resolve('../tests/verify-cookie-auth.spec.js');
    delete require.cache[spec];
    require(spec);
    Module._load = originalLoad;
    const access = { name: 'ACCESS_TOKEN', value: 'synthetic-access-secret', httpOnly: true, expires: -1 };
    const xsrf = { name: 'XSRF-TOKEN', value: 'synthetic-xsrf-secret', expires: -1 };
    let cookieCalls = 0;
    const listeners = {};
    const response = { url: () => 'http://localhost:8080/api/auth/login', status: () => 200,
      json: async () => failure === 'body' ? { token: 'synthetic-body-secret' } : {} };
    const meResponse = { status: () => 200, json: async () => ({ email: failure === 'email' ? 'synthetic-private@example.test' : 'admin@tuhospedaje.com' }) };
    const page = {
      on: (event, fn) => { listeners[event] = fn; }, off: () => {},
      goto: async () => {}, locator: selector => ({
        fill: async value => { fillArguments.push(value); },
        evaluate: async (fn, value) => {
          const originalInput = global.HTMLInputElement;
          const originalEvent = global.Event;
          class Input {
            set value(v) { this.entered = v; }
            dispatchEvent(event) { this.dispatched = event; }
          }
          global.HTMLInputElement = Input;
          global.Event = class { constructor(type, options) { this.type = type; this.bubbles = options.bubbles; } };
          try {
            const input = new Input();
            fn(input, value);
            passwordEntries.push({ selector, value: input.entered, event: input.dispatched });
          } finally {
            global.HTMLInputElement = originalInput;
            global.Event = originalEvent;
          }
        },
        evaluateAll: async fn => {
          const input = { value: 'synthetic-password' };
          fn([input]);
          assert.equal(input.value, '');
        },
        click: async () => { listeners.response?.(response); },
      }),
      waitForURL: async () => {}, getByRole: () => ({}), mainFrame: () => ({}),
      waitForResponse: async () => meResponse, reload: async () => {}, url: () => 'http://localhost:5173/',
      evaluate: async (fn, args) => {
        if (args.xsrfValue) return 204;
        const requests = [];
        const originalFetch = global.fetch;
        global.fetch = async (url, options) => { requests.push({ url, options }); return { status: 403 }; };
        try { return await fn(args); } finally { global.fetch = originalFetch; csrfRequests.push(...requests); }
      },
    };
    const context = { cookies: async () => {
      cookieCalls++;
      return cookieCalls === 2 && failure !== 'leftover' ? [xsrf] : [access, xsrf];
    } };
    const errors = [];
    for (const item of cases) {
      cookieCalls = 0;
      try { await item.fn({ page, context }); } catch (error) { errors.push(error.message); }
      await afterEach({ page, context });
    }
    return { options, logs, errors, count: cases.length, fillArguments, passwordEntries, csrfRequests };
  } finally {
    Module._load = originalLoad;
    console.log = oldLog;
    if (oldPassword === undefined) delete process.env.TEST_ADMIN_PASSWORD;
    else process.env.TEST_ADMIN_PASSWORD = oldPassword;
  }
}

test('cookie authentication spec keeps synthetic secrets out of output on success and failure', async () => {
  for (const scenario of ['success', 'body', 'email', 'leftover']) {
    const result = await runSpec(scenario);
    assert.equal(result.count, 4);
    assert.deepEqual(result.options, { trace: 'off', screenshot: 'off', video: 'off' });
    assert.equal(result.errors.length, scenario === 'success' ? 0 : 1);
    assert.equal(result.fillArguments.includes('synthetic-password'), false, 'password must not appear in reported fill arguments');
    assert.equal(result.passwordEntries.length, 4);
    for (const entry of result.passwordEntries) {
      assert.equal(entry.selector, 'input[name="password"]');
      assert.equal(entry.value, 'synthetic-password');
      assert.equal(entry.event.type, 'input');
      assert.equal(entry.event.bubbles, true);
    }
    assert.equal(result.csrfRequests.length, 2);
    assert.equal(result.csrfRequests[0].options.headers['X-XSRF-TOKEN'], undefined);
    assert.equal(result.csrfRequests[1].options.headers['X-XSRF-TOKEN'], 'tampered-token');
    const output = [...result.logs, ...result.errors].join('\n');
    for (const secret of ['synthetic-password', 'synthetic-access-secret', 'synthetic-xsrf-secret', 'synthetic-body-secret', 'synthetic-private@example.test', 'admin@tuhospedaje.com']) {
      assert.equal(output.includes(secret), false, `sensitive value leaked in ${scenario}`);
    }
  }
});
