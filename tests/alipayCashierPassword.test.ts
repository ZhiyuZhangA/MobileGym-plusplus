import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { getCashierExpectedPassword } from '../apps/Alipay/pages/CashierPage';
import { PayPinDisplay } from '../os/components/PayPinDisplay';

describe('Alipay cashier payment password', () => {
  it.each([true, false])('only displays masked progress without a keyboard target (boxed=%s)', (boxed) => {
    const html = renderToStaticMarkup(createElement(PayPinDisplay, { value: '07126', boxed }));
    expect(html.match(/<span\b/g)).toHaveLength(6);
    expect(html.match(/●/g)).toHaveLength(5);
    expect(html).not.toContain('07126');
    expect(html).not.toMatch(/<(input|textarea|button)\b|contenteditable|tabindex/i);
  });

  it('uses the current Alipay account payment password instead of a standalone default', () => {
    expect(getCashierExpectedPassword({ paymentPassword: '123456' })).toBe('123456');
    expect(getCashierExpectedPassword({ paymentPassword: '654321' })).toBe('654321');
  });
});
