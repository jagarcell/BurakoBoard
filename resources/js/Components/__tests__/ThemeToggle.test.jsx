import { fireEvent, render, screen } from '@testing-library/react';
import ThemeToggle from '@/Components/ThemeToggle';

describe('ThemeToggle', () => {
    beforeEach(() => {
        localStorage.clear();
        document.documentElement.classList.remove('dark');
    });

    afterEach(() => {
        document.documentElement.classList.remove('dark');
        vi.restoreAllMocks();
    });

    it('reflects an already initialized dark page on first mount', () => {
        document.documentElement.classList.add('dark');

        render(<ThemeToggle />);

        expect(screen.getByRole('button', { name: 'Switch to light mode' })).toHaveAttribute('aria-pressed', 'true');
    });

    it('switches themes immediately and remembers the choice', () => {
        const { unmount } = render(<ThemeToggle />);
        fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
        expect(document.documentElement).toHaveClass('dark');
        expect(localStorage.getItem('burakoboard-theme')).toBe('dark');
        expect(screen.getByRole('button', { name: 'Switch to light mode' })).toHaveAttribute('aria-pressed', 'true');

        unmount();
        render(<ThemeToggle />);
        fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }));
        expect(document.documentElement).not.toHaveClass('dark');
        expect(localStorage.getItem('burakoboard-theme')).toBe('light');
    });

    it('synchronizes changes from another tab', () => {
        render(<ThemeToggle />);
        fireEvent(window, new StorageEvent('storage', { key: 'burakoboard-theme', newValue: 'dark' }));
        expect(document.documentElement).toHaveClass('dark');
        expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument();

        fireEvent(window, new StorageEvent('storage', { key: null, newValue: null }));
        expect(document.documentElement).not.toHaveClass('dark');
    });

    it('keeps the active theme and reports a storage failure', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage unavailable'); });
        render(<ThemeToggle />);
        fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
        expect(document.documentElement).toHaveClass('dark');
        expect(screen.getByRole('status')).toHaveTextContent('Theme preference could not be saved.');
        expect(warn).toHaveBeenCalledWith('Could not save theme preference', expect.objectContaining({ error: expect.any(Error) }));
    });

    it('clears the save error after a subsequent successful toggle', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new Error('Storage unavailable'); });
        render(<ThemeToggle />);

        fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
        expect(screen.getByRole('status')).toHaveTextContent('Theme preference could not be saved.');

        fireEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }));
        expect(screen.queryByRole('status')).not.toBeInTheDocument();
        expect(document.documentElement).not.toHaveClass('dark');
        expect(localStorage.getItem('burakoboard-theme')).toBe('light');
    });

    it('clears the save error only for a valid theme update from another tab', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage unavailable'); });
        render(<ThemeToggle />);

        fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
        fireEvent(window, new StorageEvent('storage', { key: 'other-key', newValue: 'light' }));
        fireEvent(window, new StorageEvent('storage', { key: 'burakoboard-theme', newValue: 'unexpected' }));
        expect(screen.getByRole('status')).toHaveTextContent('Theme preference could not be saved.');

        fireEvent(window, new StorageEvent('storage', { key: 'burakoboard-theme', newValue: 'dark' }));
        expect(screen.queryByRole('status')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Switch to light mode' })).toHaveAttribute('aria-pressed', 'true');
    });
});
