import { useEffect, useState } from 'react';

const THEME_KEY = 'burakoboard-theme';

export default function ThemeToggle() {
    const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
    const [saveError, setSaveError] = useState(false);

    useEffect(() => {
        const syncTheme = (event) => {
            if (event.key !== THEME_KEY && event.key !== null) return;
            const nextDark = event.newValue === 'dark';
            document.documentElement.classList.toggle('dark', nextDark);
            setDark(nextDark);
            if (event.key === THEME_KEY && ['dark', 'light'].includes(event.newValue)) {
                setSaveError(false);
            }
        };
        window.addEventListener('storage', syncTheme);
        return () => window.removeEventListener('storage', syncTheme);
    }, []);

    const toggleTheme = () => {
        const nextDark = !dark;
        document.documentElement.classList.toggle('dark', nextDark);
        setDark(nextDark);
        try {
            localStorage.setItem(THEME_KEY, nextDark ? 'dark' : 'light');
            setSaveError(false);
        } catch (error) {
            console.warn('Could not save theme preference', { error });
            setSaveError(true);
        }
    };

    return (
        <div className="relative">
            <button
                type="button"
                aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
                aria-pressed={dark}
                onClick={toggleTheme}
                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-slate-700 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:text-slate-200 dark:hover:bg-slate-700"
            >
                {dark ? (
                    <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <circle cx="12" cy="12" r="4" />
                        <path strokeLinecap="round" d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
                    </svg>
                ) : (
                    <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" />
                    </svg>
                )}
            </button>
            {saveError && (
                <p role="status" className="absolute right-0 z-50 mt-1 w-52 rounded bg-white p-2 text-sm text-red-700 shadow dark:bg-slate-800 dark:text-red-300">
                    Theme preference could not be saved.
                </p>
            )}
        </div>
    );
}
