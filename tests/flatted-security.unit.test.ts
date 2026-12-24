import { describe, expect, it } from 'vitest';
import { parse } from 'flatted';

// A bounded regression for raw JSON literal nesting, distinct from $ref chains.
describe('flatted raw-literal parser depth safety', () => {
  const depth = 2500;

  it('parses deeply nested array literals without recursive stack overflow', () => {
    let value: unknown = parse('[' + '['.repeat(depth) + '1' + ']'.repeat(depth) + ']');
    for (let i = 0; i < depth; i++) {
      if (!Array.isArray(value) || value.length !== 1) throw new Error('Unexpected array structure');
      value = value[0];
    }
    expect(value).toBe(1);
  });

  it('parses deeply nested object literals without recursive stack overflow', () => {
    let value: unknown = parse('[' + '{"item":'.repeat(depth) + '1' + '}'.repeat(depth) + ']');
    for (let i = 0; i < depth; i++) {
      if (typeof value !== 'object' || value === null || !('item' in value)) throw new Error('Unexpected object structure');
      value = value.item;
    }
    expect(value).toBe(1);
  });
});
