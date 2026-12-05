import { convert, daysUntil } from './units';

describe('units', () => {
  it('converts within a family', () => {
    expect(convert(1, 'KG', 'G')).toBe(1000);
    expect(convert(500, 'ML', 'L')).toBe(0.5);
    expect(convert(3, 'TSP', 'TBSP')).toBeCloseTo(1);
  });
  it('rejects cross-family conversion', () => expect(convert(1, 'KG', 'L')).toBeNull());
  it('computes days until', () => {
    const now = Date.now();
    expect(daysUntil(new Date(now + 2 * 86_400_000 - 1000), now)).toBe(2);
    expect(daysUntil(null)).toBeNull();
  });
});
