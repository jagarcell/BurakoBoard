import { fireEvent, render, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PlayerOrderCard from '@/Components/PlayerOrderCard';
import SectionNavigator from '@/Components/SectionNavigator';

function makeSection(name, label, top) {
    const target = document.createElement('div');
    target.getBoundingClientRect = () => ({ top, left: 0, right: 0, bottom: top, width: 0, height: 0 });
    return { name, label, target };
}

describe('SectionNavigator', () => {
    let scrollToSpy;
    let matchMediaSpy;

    beforeEach(() => {
        scrollToSpy = vi.fn();
        window.scrollTo = scrollToSpy;
        window.scrollY = 0;
        window.innerHeight = 800;
        matchMediaSpy = vi.fn().mockReturnValue({ matches: false });
        window.matchMedia = matchMediaSpy;
        Object.defineProperty(document.documentElement, 'scrollHeight', {
            configurable: true,
            value: 4000,
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('is hidden by default and reveals the panel with the arrow flipping direction when toggled', () => {
        render(<SectionNavigator sections={[makeSection('home', 'Home', 0)]} />);

        expect(screen.queryByRole('button', { name: 'Home' })).not.toBeInTheDocument();

        const toggle = screen.getByRole('button', { name: 'Show section navigator' });
        expect(toggle).toHaveAttribute('aria-expanded', 'false');
        expect(toggle).toHaveClass('w-6', 'rounded-l-lg', 'justify-center');
        expect(toggle.querySelector('path')).toHaveAttribute('d', 'm15 18-6-6 6-6');

        fireEvent.click(toggle);

        const openToggle = screen.getByRole('button', { name: 'Hide section navigator' });
        expect(openToggle).toHaveAttribute('aria-expanded', 'true');
        expect(openToggle).toHaveClass('w-12', 'rounded-tl-lg', 'justify-center');
        expect(openToggle).not.toHaveClass('w-6', 'rounded-l-lg');
        expect(openToggle.querySelector('path')).toHaveAttribute('d', 'm9 18 6-6-6-6');
        expect(screen.getByRole('button', { name: 'Home' })).toBeInTheDocument();

        const navigator = screen.getByRole('navigation', { name: 'Section navigator' });
        expect(navigator).toHaveClass('flex-col');
        expect(navigator.firstElementChild).toBe(openToggle);
        expect(navigator.lastElementChild).toContainElement(screen.getByRole('button', { name: 'Home' }));

        fireEvent.click(openToggle);
        expect(screen.getByRole('button', { name: 'Show section navigator' }))
            .toHaveClass('w-6', 'rounded-l-lg');
        expect(screen.getByRole('button', { name: 'Show section navigator' })).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByRole('button', { name: 'Home' })).not.toBeInTheDocument();
    });

    it('scrolls every section flush to the top, adding spacer height for the last section if needed', () => {
        const sections = [
            makeSection('home', 'Home', 0),
            makeSection('game', 'Game Hub', 500),
            makeSection('history', 'Round History', 3900),
        ];

        render(<SectionNavigator sections={sections} />);
        fireEvent.click(screen.getByRole('button', { name: 'Show section navigator' }));

        fireEvent.click(screen.getByRole('button', { name: 'Game Hub' }));
        expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 500, behavior: 'smooth' });

        // The last section sits close enough to the end of the page that scrolling it to the
        // top would overshoot the available scroll height without the spacer trick.
        fireEvent.click(screen.getByRole('button', { name: 'Round History' }));
        expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 3900, behavior: 'smooth' });
    });

    it('disables icons for unavailable sections but keeps Home enabled', () => {
        const sections = [
            { name: 'home', label: 'Home', target: null },
            { name: 'playerOrder', label: 'Player Order', target: null },
            makeSection('teams', 'Teams', 200),
        ];

        render(<SectionNavigator sections={sections} />);
        fireEvent.click(screen.getByRole('button', { name: 'Show section navigator' }));

        expect(screen.getByRole('button', { name: 'Home' })).toBeEnabled();
        expect(screen.getByRole('button', { name: 'Player Order' })).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Teams' })).toBeEnabled();
    });

    it('scrolls instantly instead of smoothly when the user prefers reduced motion', () => {
        matchMediaSpy.mockReturnValue({ matches: true });

        render(<SectionNavigator sections={[makeSection('teams', 'Teams', 200)]} />);
        fireEvent.click(screen.getByRole('button', { name: 'Show section navigator' }));
        fireEvent.click(screen.getByRole('button', { name: 'Teams' }));

        expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 200, behavior: 'auto' });
    });

    it('opens the player order card and seating on navigation, including repeated navigation', () => {
        function Board() {
            const [target, setTarget] = useState(null);
            const actionRef = useRef(null);
            const teams = [
                { id: 1, players: [{ id: 1, display_name: 'Alice', seat_number: 1 }] },
                { id: 2, players: [{ id: 2, display_name: 'Bob', seat_number: 2 }] },
            ];
            return (
                <>
                    <PlayerOrderCard
                        actionRef={actionRef}
                        gameSummary={{ game: { current_round_number: 0 }, round_roles: [] }}
                        sectionRef={setTarget}
                        selectedGame={{ id: 1, status: 'in_progress', user_role: 'viewer' }}
                        teams={teams}
                    />
                    <SectionNavigator sections={[{
                        name: 'playerOrder',
                        label: 'Player Order',
                        target,
                        onNavigate: () => actionRef.current?.expand(),
                    }]} />
                </>
            );
        }

        render(<Board />);
        fireEvent.click(screen.getByRole('button', { name: 'Show section navigator' }));
        fireEvent.click(screen.getByRole('button', { name: 'Table seating' }));
        expect(screen.getByRole('button', { name: 'Table seating' })).toHaveAttribute('aria-expanded', 'false');

        fireEvent.click(screen.getByRole('button', { name: 'Player Order' }));
        expect(screen.getByRole('button', { name: 'Table seating' })).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByText('Round 1 — Seating & Roles')).toBeInTheDocument();
        expect(scrollToSpy).toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: 'Table seating' }));
        fireEvent.click(screen.getByRole('button', { name: 'Collapse player order' }));
        expect(screen.getByRole('button', { name: 'Table seating' })).toHaveAttribute('aria-expanded', 'false');
        expect(screen.getByRole('button', { name: 'Seat 1 · Alice' })).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Player Order' }));
        expect(screen.getByRole('button', { name: 'Table seating' })).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByText('Round 1 — Seating & Roles')).toBeInTheDocument();
        expect(scrollToSpy).toHaveBeenCalledTimes(2);
    });
});
