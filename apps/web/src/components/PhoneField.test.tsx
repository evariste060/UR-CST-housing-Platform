import { describe, expect, it } from 'vitest';
import { joinPhone, splitPhone } from './PhoneField';

describe('PhoneField helpers', () => {
  it('uses Rwanda by default and drops the leading 0', () => {
    expect(splitPhone('')).toEqual({ code: '+250', local: '' });
    expect(splitPhone('0788 000 000')).toEqual({ code: '+250', local: '788 000 000' });
  });

  it('reads a saved country code', () => {
    expect(splitPhone('+256 772 000 000')).toEqual({ code: '+256', local: '772 000 000' });
  });

  it('knows every country code, including shared and short ones', () => {
    expect(splitPhone('+1 416 555 0100')).toEqual({ code: '+1', local: '416 555 0100' });
    expect(splitPhone('+44 7700 900000')).toEqual({ code: '+44', local: '7700 900000' });
  });

  it('joins the code and the number, and keeps empty as empty', () => {
    expect(joinPhone('+250', '0788 000 000')).toBe('+250 788 000 000');
    expect(joinPhone('+250', '   ')).toBe('');
  });
});
