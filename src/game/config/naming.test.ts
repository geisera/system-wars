import { describe, expect, it } from 'vitest';
import { OUTPOST_NAME, normalizeOutpostName } from './naming';

describe('normalizeOutpostName', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeOutpostName('  Forward   Base\tOne  ')).toEqual({ ok: true, name: 'Forward Base One' });
  });

  it('enforces length bounds', () => {
    expect(normalizeOutpostName('ab').ok).toBe(false);
    expect(normalizeOutpostName('   ').ok).toBe(false);
    expect(normalizeOutpostName('x'.repeat(OUTPOST_NAME.maxLength)).ok).toBe(true);
    expect(normalizeOutpostName('x'.repeat(OUTPOST_NAME.maxLength + 1)).ok).toBe(false);
  });

  it('counts characters, not UTF-16 units', () => {
    expect(normalizeOutpostName('🛰'.repeat(OUTPOST_NAME.maxLength)).ok).toBe(true);
  });

  it('rejects control characters', () => {
    expect(normalizeOutpostName('Base\u0000One').ok).toBe(false);
  });
});
