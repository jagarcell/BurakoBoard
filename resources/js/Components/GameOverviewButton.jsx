/**
 * GameOverviewButton
 *
 * A tiny control button fixed to the left edge of the viewport, vertically centered, showing an
 * "open eye" icon. Clicking it is meant to open the full-screen {@link GameOverviewModal}.
 *
 * @param {Object} props
 * @param {() => void} props.onClick - Called when the button is activated.
 * @return {JSX.Element}
 *
 * Logic: Purely presentational — renders a fixed-position icon button docked to the left edge and
 * delegates the open behavior to the parent via `onClick`.
 */
export default function GameOverviewButton({ onClick }) {
    return (
        <button
            aria-label="Show game overview"
            className="fixed left-0 top-1/2 z-40 flex h-11 w-6 -translate-y-1/2 items-center justify-center rounded-r-lg bg-slate-200/50 text-slate-800 shadow-sm transition-colors hover:bg-slate-300/80 dark:bg-slate-700/50 dark:text-slate-100 dark:hover:bg-slate-600/80"
            onClick={onClick}
            title="Show game overview"
            type="button"
        >
            <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" viewBox="0 0 24 24">
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                <circle cx="12" cy="12" r="3" />
            </svg>
        </button>
    );
}
