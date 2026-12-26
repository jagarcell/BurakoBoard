/**
 * Determines whether the current browser identifies itself as a mobile device.
 *
 * @param {Navigator} browser Browser navigator data to inspect.
 * @return {boolean} Whether the browser is running on a mobile device.
 *
 * Logic: Uses the User-Agent Client Hint when it identifies a mobile device and
 * falls back to common phone and tablet user-agent tokens for browsers without
 * that hint. Android TV user agents without mobile or tablet tokens remain desktop.
 */
export function isMobileDevice(browser = navigator) {
    return browser?.userAgentData?.mobile === true
        || /Android.*Mobile|iPhone|iPad|iPod|Windows Phone|Mobile|Tablet/i.test(browser?.userAgent ?? '');
}
