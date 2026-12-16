import { Fragment, useLayoutEffect, useRef, useState } from 'react';
import SectionIcon from '@/Components/SectionIcon';

/**
 * SectionNavigator
 *
 * A floating, vertically-centered navigation bar docked to the right edge of the
 * viewport. Hidden by default behind a small pull-arrow above it, it lists an icon per
 * dashboard section and scrolls the matching section to the top of the page
 * when clicked.
 *
 * @param {Object} props
 * @param {Array<{name: string, label: string, target: (HTMLElement|null), onNavigate?: Function}>} props.sections
 *        - Ordered list of sections to show. `target` is the DOM node to scroll to, or
 *          `null` when the section is not currently available/rendered (its button is
 *          disabled in that case) — except for 'home', which is always enabled.
 *          An optional onNavigate action runs when the section is selected.
 * @return {JSX.Element}
 *
 * Logic: Keeps an `open` flag toggled by the pull-arrow button. When a section button is
 * clicked, computes the target's absolute top offset and scrolls the window to it. Because
 * the last section(s) may not have enough page height below them to reach the very top of
 * the viewport, a spacer element rendered in normal document flow (a sibling of the fixed
 * `<nav>`, not a child of it) is grown just enough (`extraSpace`) to guarantee any section
 * can be scrolled flush to the top — a spacer nested inside the fixed nav would not expand
 * the document's scrollable height, since fixed-position elements are removed from flow.
 */
export default function SectionNavigator({ sections }) {
    const [open, setOpen] = useState(false);
    const [navigation, setNavigation] = useState(null);
    const spacerRef = useRef(null);

    useLayoutEffect(() => {
        if (!navigation) return;

        const { target } = navigation;
        const top = target ? target.getBoundingClientRect().top + window.scrollY : 0;
        const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

        window.scrollTo({
            top,
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
        });
    }, [navigation]);

    const navigate = ({ target, onNavigate }) => {
        onNavigate?.();
        const previousSpacerHeight = spacerRef.current?.offsetHeight ?? 0;
        const pageHeight = document.documentElement.scrollHeight - previousSpacerHeight;
        const targetTop = target ? target.getBoundingClientRect().top + window.scrollY : 0;
        const extraSpace = target
            ? Math.max(0, Math.ceil(targetTop + window.innerHeight - pageHeight))
            : 0;

        setNavigation({ target, extraSpace });
    };

    return (
        <Fragment>
            <nav
                aria-label="Section navigator"
                className="fixed right-0 top-1/2 z-40 flex max-h-[50vh] -translate-y-1/2 flex-col items-end"
            >
                <button
                    aria-expanded={open}
                    aria-label={open ? 'Hide section navigator' : 'Show section navigator'}
                    className={`flex h-11 shrink-0 items-center justify-center bg-slate-200/50 text-slate-800 shadow-sm transition-colors hover:bg-slate-300/80 dark:bg-slate-700/50 dark:text-slate-100 dark:hover:bg-slate-600/80 ${open ? 'w-12 rounded-tl-lg' : 'w-6 rounded-l-lg'}`}
                    onClick={() => setOpen((prev) => !prev)}
                    type="button"
                >
                    <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path d={open ? 'm9 18 6-6-6-6' : 'm15 18-6-6 6-6'} strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                </button>

                {open && (
                    <div className="min-h-0 w-12 overflow-y-auto rounded-bl-lg bg-slate-200/50 text-slate-800 shadow-sm dark:bg-slate-700/50 dark:text-slate-100">
                        {sections.map((section, index) => (
                            <div className="flex flex-col items-center" key={section.name}>
                                {index > 0 && (
                                    <div aria-hidden="true" className="w-3/4 border-t border-slate-500/40" />
                                )}
                                <button
                                    aria-label={section.label}
                                    className="flex h-11 w-11 items-center justify-center text-slate-700 transition-colors hover:bg-slate-300/60 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-600/60"
                                    disabled={section.name !== 'home' && !section.target}
                                    onClick={() => navigate(section)}
                                    title={section.label}
                                    type="button"
                                >
                                    <SectionIcon name={section.name} />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </nav>

            <div aria-hidden="true" ref={spacerRef} style={{ height: navigation?.extraSpace ?? 0 }} />
        </Fragment>
    );
}
