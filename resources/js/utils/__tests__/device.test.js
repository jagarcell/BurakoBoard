import { describe, expect, it } from 'vitest';
import { isMobileDevice } from '@/utils/device';

describe('isMobileDevice', () => {
    it.each([
        ['Android phone user agent', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel) Mobile' }, true],
        ['iPhone user agent', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' }, true],
        ['tablet user agent', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Tablet)' }, true],
        ['mobile client hint', { userAgentData: { mobile: true }, userAgent: 'Browser' }, true],
        ['desktop client hint', { userAgentData: { mobile: false }, userAgent: 'Desktop Browser' }, false],
        ['Android TV user agent', { userAgent: 'Mozilla/5.0 (Linux; Android 12; AFTMM Build/TV)' }, false],
        ['desktop user agent', { userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' }, false],
    ])('detects %s', (_description, browser, expected) => {
        expect(isMobileDevice(browser)).toBe(expected);
    });
});
