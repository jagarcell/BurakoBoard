import { useEffect, useState } from 'react';

/**
 * Requests a screen wake lock while a game is selected and the page is visible.
 *
 * @param {boolean} enabled Whether a game is selected.
 * @returns {boolean} Whether the screen cannot currently be kept awake.
 */
export default function useScreenWakeLock(enabled) {
    const [unavailable, setUnavailable] = useState(false);

    useEffect(() => {
        if (!enabled) {
            setUnavailable(false);
            return;
        }

        if (!navigator.wakeLock?.request) {
            setUnavailable(true);
            return;
        }

        let disposed = false;
        let generation = 0;
        let pending = false;
        let sentinel = null;

        const release = async (lock) => {
            try {
                await lock.release();
            } catch (error) {
                console.warn('Unable to release screen wake lock.', error);
            }
        };

        const request = async () => {
            if (disposed || document.visibilityState !== 'visible' || pending || (sentinel && !sentinel.released)) {
                return;
            }

            pending = true;
            const requestGeneration = generation;
            try {
                const lock = await navigator.wakeLock.request('screen');
                if (disposed || requestGeneration !== generation || document.visibilityState !== 'visible') {
                    await release(lock);
                    return;
                }
                if (lock.released) {
                    setUnavailable(true);
                    return;
                }

                sentinel = lock;
                lock.addEventListener('release', () => {
                    if (sentinel === lock) {
                        sentinel = null;
                        if (!disposed && document.visibilityState === 'visible') {
                            setUnavailable(true);
                        }
                    }
                }, { once: true });
                setUnavailable(false);
            } catch (error) {
                console.warn('Unable to acquire screen wake lock.', error);
                if (!disposed && requestGeneration === generation && document.visibilityState === 'visible') {
                    setUnavailable(true);
                }
            } finally {
                if (requestGeneration === generation) {
                    pending = false;
                }
            }
        };

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                void request();
                return;
            }

            generation += 1;
            pending = false;
            if (sentinel) {
                const lock = sentinel;
                sentinel = null;
                void release(lock);
            }
        };

        const handlePageShow = (event) => {
            if (event.persisted) {
                void request();
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('pageshow', handlePageShow);
        void request();

        return () => {
            disposed = true;
            generation += 1;
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('pageshow', handlePageShow);
            if (sentinel) {
                const lock = sentinel;
                sentinel = null;
                void release(lock);
            }
        };
    }, [enabled]);

    return enabled && unavailable;
}
