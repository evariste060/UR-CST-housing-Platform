import { describe, expect, it } from 'vitest';
import { areaCodePath, areaLevel, CAMPUS, distanceKm, insideOutline, type Outline } from './geo';

describe('area codes', () => {
  it('reads the level from the length of the code', () => {
    expect(areaLevel('1')).toBe('PROVINCE');
    expect(areaLevel('11')).toBe('DISTRICT');
    expect(areaLevel('1101')).toBe('SECTOR');
    expect(areaLevel('110101')).toBe('CELL');
    expect(areaLevel('11010102')).toBe('VILLAGE');
    expect(areaLevel('110')).toBeUndefined();
    expect(areaLevel('ab')).toBeUndefined();
  });

  it('lists the codes above a village', () => {
    expect(areaCodePath('11010102')).toEqual(['1', '11', '1101', '110101', '11010102']);
  });
});

describe('distanceKm', () => {
  it('is zero at campus and about 1.1 km a hundredth of a degree away', () => {
    expect(distanceKm(CAMPUS)).toBe(0);
    expect(distanceKm({ lat: CAMPUS.lat - 0.01, lng: CAMPUS.lng })).toBe(1.1);
  });
});

describe('insideOutline', () => {
  const square: Outline = [
    [
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
      [0, 0],
    ],
  ];

  it('finds a point inside and outside', () => {
    expect(insideOutline({ lat: 1, lng: 1 }, square)).toBe(true);
    expect(insideOutline({ lat: 3, lng: 1 }, square)).toBe(false);
  });

  it('treats an inner ring as a hole', () => {
    const hole: Outline = [
      ...square,
      [
        [0.5, 0.5],
        [1.5, 0.5],
        [1.5, 1.5],
        [0.5, 1.5],
        [0.5, 0.5],
      ],
    ];
    expect(insideOutline({ lat: 1, lng: 1 }, hole)).toBe(false);
  });
});
