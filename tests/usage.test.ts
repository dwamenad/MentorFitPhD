import { test } from 'node:test';
import assert from 'node:assert/strict';
import { disableUsage, enableUsage, readUsage, recordUsage } from '../src/lib/usage';

test('usage is opt-in, counts recovery and returns, and keeps first activation', t => {
  const initial = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let raw: string | null = null;
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem: () => raw,
    setItem: (_: string, v: string) => { raw = v; },
    removeItem: () => { raw = null; },
  }});
  t.after(() => {
    if (initial) Object.defineProperty(globalThis,'localStorage',initial);
    else Reflect.deleteProperty(globalThis,'localStorage');
  });
  const clock = t.mock.method(Date, 'now', () => 10000);
  recordUsage('visit');
  assert.equal(raw,null);
  assert.ok(enableUsage());
  recordUsage('failed',510);
  clock.mock.mockImplementation(() => 12000);
  recordUsage('completed',210,2,3);
  recordUsage('shortlistSaved');
  clock.mock.mockImplementation(() => 2012000);
  recordUsage('visit');
  recordUsage('useful');
  const data = readUsage()!;
  assert.equal(data.recovered,1);
  assert.equal(data.latencyMs,720);
  assert.equal(data.activationSeconds,2);
  assert.equal(data.usefulSeconds,2002);
  assert.equal(data.returnVisit,1);
  disableUsage();
  recordUsage('completed');
  assert.equal(raw,null);
});
