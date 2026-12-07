/**
 * Shared SVG path data for each dashboard section icon, keyed by section name.
 *
 * @type {Record<string, JSX.Element>}
 */
const ICON_PATHS = {
    home: <path d="M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5M9 21v-7h6v7" />,
    game: <path d="M7 8h10a4 4 0 0 1 3.8 2.8l1.1 3.5a3 3 0 0 1-4.9 3.1L14.5 15h-5l-2.5 2.4a3 3 0 0 1-4.9-3.1l1.1-3.5A4 4 0 0 1 7 8Zm0 2v4m-2-2h4m7-1h.01M18 13h.01" />,
    teams: <path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m6-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm10 10v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />,
    playerOrder: <path d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />,
    scoring: <path d="M5 3h14v18H5zM8 7h8M8 11h2m4 0h2m-8 4h2m4 0h2m-8 3h2m4 0h2" />,
    history: <path d="M3 12a9 9 0 1 0 2.6-6.4L3 8m0-5v5h5m4-1v5l3 2" />,
};

/**
 * SectionIcon
 *
 * Renders a small outline SVG icon identifying one of the dashboard's sections.
 * Used in both the section headers and the floating SectionNavigator so the
 * visual language stays consistent across both locations.
 *
 * @param {Object} props
 * @param {string} props.name      - One of 'home' | 'game' | 'teams' | 'playerOrder' | 'scoring' | 'history'.
 * @param {string} [props.className] - Tailwind size classes for the SVG, defaults to 'h-5 w-5'.
 * @return {JSX.Element}
 *
 * Logic: Looks up the pre-authored path data for the requested section name and renders it
 * inside a stroke-based SVG so it inherits `currentColor` from its container.
 */
export default function SectionIcon({ name, className = 'h-5 w-5' }) {
    return (
        <svg
            aria-hidden="true"
            className={className}
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.75"
            viewBox="0 0 24 24"
        >
            {ICON_PATHS[name]}
        </svg>
    );
}
