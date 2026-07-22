import { getPath, setPath } from './pathUtils';

describe('pathUtils', () => {
  it('getPath reads a nested value by dot path', () => {
    expect(getPath({ a: { b: 'value' } }, 'a.b')).toBe('value');
  });

  it('getPath returns undefined for a missing path without throwing', () => {
    expect(getPath({ a: {} }, 'a.b.c')).toBeUndefined();
  });

  it('setPath writes a nested value, creating intermediate objects', () => {
    const target = {};
    setPath(target, 'a.b', 'value');
    expect(target).toEqual({ a: { b: 'value' } });
  });
});
