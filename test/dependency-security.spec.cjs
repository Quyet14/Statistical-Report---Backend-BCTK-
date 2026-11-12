const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const merge = createRequire(require.resolve('jest-config'))('deepmerge');
assert.equal(merge, createRequire(require.resolve('fork-ts-checker-webpack-plugin'))('deepmerge'));

test('merge never changes the result prototype through target, source or nested __proto__', () => {
  const poisoned = () => JSON.parse('{"__proto__":{"injected":true},"safe":1}');
  for (const [target, source] of [[poisoned(), {}], [Object.create(null), poisoned()], [{ nested: poisoned() }, {}], [{}, { nested: poisoned() }]]) {
    const result = merge(target, source);
    assert.equal(Object.getPrototypeOf(result), Object.prototype);
    assert.equal(result.injected, undefined);
    if (result.nested) {
      assert.equal(Object.getPrototypeOf(result.nested), Object.prototype);
      assert.equal(result.nested.injected, undefined);
    }
    assert.equal({}.injected, undefined);
  }
  const result = merge(poisoned(), {});
  const descriptor = Object.getOwnPropertyDescriptor(result, '__proto__');
  assert.equal(descriptor.value.injected, true);
  assert.equal(descriptor.enumerable, true);
  assert.equal(descriptor.writable, true);
  assert.equal(descriptor.configurable, true);
});

test('merge retains Jest/Nest configuration semantics and special object behavior', () => {
  assert.deepEqual(merge.all([{ globals: { a: 1 }, paths: ['one'] }, { globals: { b: 2 }, paths: ['two'] }]), { globals: { a: 1, b: 2 }, paths: ['one', 'two'] });
  const symbol = Symbol('config');
  const date = new Date(0), expression = /safe/;
  const original = { nested: { x: 1 }, date, expression, [symbol]: { value: 1 } };
  const result = merge(original, { nested: { y: 2 } });
  assert.deepEqual(result.nested, { x: 1, y: 2 });
  assert.notEqual(result.nested, original.nested);
  assert.deepEqual(result[symbol], { value: 1 });
  assert.equal(result.date, date);
  assert.equal(result.expression, expression);
  assert.equal(merge(original, {}, { clone: false }).nested, original.nested);
  assert.deepEqual(merge({ items: [1] }, { items: [2] }, { arrayMerge: (_, source) => source }), { items: [2] });
  assert.deepEqual(merge({ value: { x: 1 } }, { value: { x: 2 } }, { customMerge: key => key === 'value' ? () => ({ custom: true }) : undefined }), { value: { custom: true } });
  const pollutedConstructor = merge({}, JSON.parse('{"constructor":{"prototype":{"injected":true}}}'));
  assert.equal(pollutedConstructor.injected, undefined);
  assert.equal({}.injected, undefined);
});
