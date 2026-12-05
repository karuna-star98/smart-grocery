import { priceTrend, stockOf } from './stock';

describe('stock helpers', () => {
  it('sums remaining stock across mixed-unit lots', () => {
    const item = { defaultUnit: 'KG', inventory: [
      { qty: 2, consumedQty: 0.5, unit: 'KG' },
      { qty: 500, consumedQty: 0, wastedQty: 100, unit: 'G' },
    ] };
    expect(stockOf(item)).toBeCloseTo(1.9);
  });
  it('never returns negative remaining', () => {
    expect(stockOf({ defaultUnit: 'L', inventory: [{ qty: 1, consumedQty: 2, unit: 'L' }] })).toBe(0);
  });
  it('detects price trend', () => {
    expect(priceTrend([{ price: 70 }, { price: 64 }])).toBe('up');
    expect(priceTrend([{ price: 60 }, { price: 64 }])).toBe('down');
    expect(priceTrend([{ price: 64 }])).toBe('flat');
  });
});
