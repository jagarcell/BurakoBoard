import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import useScreenWakeLock from '@/hooks/useScreenWakeLock';

function createLock() {
    const lock = new EventTarget();
    lock.released = false;
    lock.release = vi.fn(async () => {
        lock.released = true;
        lock.dispatchEvent(new Event('release'));
    });
    return lock;
}

function setVisibility(value) {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value });
    document.dispatchEvent(new Event('visibilitychange'));
}

describe('useScreenWakeLock', () => {
    let request;
    let originalWakeLock;
    let originalVisibility;

    beforeEach(() => {
        originalWakeLock = Object.getOwnPropertyDescriptor(navigator, 'wakeLock');
        originalVisibility = Object.getOwnPropertyDescriptor(document, 'visibilityState');
        request = vi.fn();
        Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
        setVisibility('visible');
    });

    afterEach(() => {
        cleanup();
        if (originalWakeLock) {
            Object.defineProperty(navigator, 'wakeLock', originalWakeLock);
        } else {
            delete navigator.wakeLock;
        }
        if (originalVisibility) {
            Object.defineProperty(document, 'visibilityState', originalVisibility);
        } else {
            delete document.visibilityState;
        }
        vi.restoreAllMocks();
    });

    it('requests a lock only while enabled and releases it on deselection', async () => {
        const lock = createLock();
        request.mockResolvedValue(lock);
        const { result, rerender } = renderHook(({ enabled }) => useScreenWakeLock(enabled), {
            initialProps: { enabled: false },
        });

        expect(request).not.toHaveBeenCalled();
        rerender({ enabled: true });
        await waitFor(() => expect(request).toHaveBeenCalledWith('screen'));
        expect(result.current).toBe(false);
        rerender({ enabled: false });
        await waitFor(() => expect(lock.release).toHaveBeenCalledTimes(1));
        expect(result.current).toBe(false);
    });

    it('releases when hidden and reacquires when visible, without duplicate requests', async () => {
        const first = createLock();
        const second = createLock();
        request.mockResolvedValueOnce(first).mockResolvedValueOnce(second);
        const { unmount } = renderHook(() => useScreenWakeLock(true));
        await waitFor(() => expect(request).toHaveBeenCalledTimes(1));

        act(() => setVisibility('hidden'));
        await waitFor(() => expect(first.release).toHaveBeenCalledTimes(1));
        act(() => setVisibility('visible'));
        await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
        act(() => setVisibility('visible'));
        expect(request).toHaveBeenCalledTimes(2);

        unmount();
        await waitFor(() => expect(second.release).toHaveBeenCalledTimes(1));
    });

    it('releases a late request after deselection', async () => {
        const lock = createLock();
        let resolve;
        request.mockReturnValue(new Promise((done) => { resolve = done; }));
        const { rerender } = renderHook(({ enabled }) => useScreenWakeLock(enabled), {
            initialProps: { enabled: true },
        });

        rerender({ enabled: false });
        await act(async () => resolve(lock));
        expect(lock.release).toHaveBeenCalledTimes(1);
    });

    it('does not request a lock until an initially hidden page becomes visible', async () => {
        setVisibility('hidden');
        request.mockResolvedValue(createLock());
        renderHook(() => useScreenWakeLock(true));

        expect(request).not.toHaveBeenCalled();
        act(() => setVisibility('visible'));
        await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    });

    it('releases a stale pending lock without disturbing the new visible lock', async () => {
        const stale = createLock();
        const current = createLock();
        let resolve;
        request.mockReturnValueOnce(new Promise((done) => { resolve = done; }))
            .mockResolvedValueOnce(current);
        const { unmount } = renderHook(() => useScreenWakeLock(true));

        act(() => setVisibility('hidden'));
        act(() => setVisibility('visible'));
        await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
        await act(async () => resolve(stale));
        expect(stale.release).toHaveBeenCalledTimes(1);
        expect(current.release).not.toHaveBeenCalled();
        unmount();
        expect(current.release).toHaveBeenCalledTimes(1);
    });

    it('reports an unsupported API only while enabled', () => {
        delete navigator.wakeLock;
        const { result, rerender } = renderHook(({ enabled }) => useScreenWakeLock(enabled), {
            initialProps: { enabled: true },
        });

        expect(result.current).toBe(true);
        rerender({ enabled: false });
        expect(result.current).toBe(false);
    });

    it('reports denied requests and clears the warning after a successful retry on return', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        request.mockRejectedValueOnce(new Error('Denied')).mockResolvedValueOnce(createLock());
        const { result } = renderHook(() => useScreenWakeLock(true));

        await waitFor(() => expect(result.current).toBe(true));
        expect(warn).toHaveBeenCalled();
        act(() => setVisibility('hidden'));
        act(() => setVisibility('visible'));
        await waitFor(() => expect(result.current).toBe(false));
    });

    it('reports an unexpected release and retries after BFCache restoration', async () => {
        const first = createLock();
        const second = createLock();
        request.mockResolvedValueOnce(first).mockResolvedValueOnce(second);
        const { result } = renderHook(() => useScreenWakeLock(true));
        await waitFor(() => expect(request).toHaveBeenCalledTimes(1));

        await act(async () => first.release());
        expect(result.current).toBe(true);
        const event = new Event('pageshow');
        Object.defineProperty(event, 'persisted', { value: true });
        act(() => window.dispatchEvent(event));
        await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(result.current).toBe(false));
    });

    it('reports a lock that was released before the request completed', async () => {
        const lock = createLock();
        lock.released = true;
        request.mockResolvedValue(lock);
        const { result } = renderHook(() => useScreenWakeLock(true));

        await waitFor(() => expect(result.current).toBe(true));
        expect(lock.release).not.toHaveBeenCalled();
    });
});
