import { JSDOM } from 'jsdom';
import template from '../../../views/app.blade.php?raw';

const pageWithStartupProbe = template.replace(
    /@vite\([^\n]*\)/,
    '<script>window.darkAtAppStartup = document.documentElement.classList.contains("dark");</script>',
);

describe('theme initialization', () => {
    let page;

    afterEach(() => {
        page?.window.close();
        vi.restoreAllMocks();
    });

    it.each([
        ['dark', true],
        ['light', false],
        [null, false],
        ['unexpected', false],
    ])('applies saved preference %s before the app starts', (preference, expectedDark) => {
        page = new JSDOM(pageWithStartupProbe, {
            url: 'https://example.test/',
            runScripts: 'dangerously',
            beforeParse(window) {
                if (preference !== null) {
                    window.localStorage.setItem('burakoboard-theme', preference);
                }
            },
        });

        expect(page.window.darkAtAppStartup).toBe(expectedDark);
        expect(page.window.document.documentElement.classList.contains('dark')).toBe(expectedDark);
    });

    it('keeps the page light and logs a failed storage read before the app starts', () => {
        const error = new Error('Storage unavailable');
        let warn;

        page = new JSDOM(pageWithStartupProbe, {
            url: 'https://example.test/',
            runScripts: 'dangerously',
            beforeParse(window) {
                vi.spyOn(window.Storage.prototype, 'getItem').mockImplementation(() => { throw error; });
                warn = vi.spyOn(window.console, 'warn').mockImplementation(() => {});
            },
        });

        expect(page.window.darkAtAppStartup).toBe(false);
        expect(page.window.document.documentElement.classList.contains('dark')).toBe(false);
        expect(warn).toHaveBeenCalledWith('Could not load theme preference', { error });
    });
});
