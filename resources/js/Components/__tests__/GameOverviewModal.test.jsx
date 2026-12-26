import '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import GameOverviewModal from '@/Components/GameOverviewModal';

describe('GameOverviewModal', () => {
    const teams = [
        { id: 1, name: 'Red Team', current_score: 350 },
        { id: 2, name: 'Blue Team', current_score: 120 },
    ];

    const baseProps = {
        isOpen: true,
        onClose: vi.fn(),
        teams,
        selectedGame: { status: 'in_progress', target_points: 500, current_round_number: 3 },
        rounds: [
            { round_number: 3, scores: [{ team_id: 1, points: 80 }, { team_id: 2, points: 20 }] },
        ],
        totalRounds: 3,
    };

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('does not render when closed', () => {
        render(<GameOverviewModal {...baseProps} isOpen={false} />);

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('shows and updates the selected game name between the overview title and close controls', () => {
        const { rerender } = render(
            <GameOverviewModal {...baseProps} selectedGame={{ ...baseProps.selectedGame, name: 'Friday Table' }} />,
        );
        const name = screen.getByText('Friday Table');

        expect(name).toHaveAttribute('title', 'Friday Table');
        expect(name.parentElement.previousElementSibling).toHaveTextContent('Game Overview');
        expect(within(name.parentElement.nextElementSibling).getByRole('button', { name: 'Close' })).toBeInTheDocument();

        rerender(<GameOverviewModal {...baseProps} selectedGame={{ ...baseProps.selectedGame, name: 'Sunday Table' }} />);
        expect(screen.getByText('Sunday Table')).toBeInTheDocument();
        expect(screen.queryByText('Friday Table')).not.toBeInTheDocument();

        rerender(<GameOverviewModal {...baseProps} selectedGame={null} />);
        expect(screen.queryByText('Sunday Table')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
    });

    it('spins the deck for ten seconds on open and restarts the timer when scores change', () => {
        vi.useFakeTimers();
        const { rerender, unmount } = render(<GameOverviewModal {...baseProps} />);
        const getOrbit = () => document.querySelector('[aria-hidden="true"] .animate-card-orbit');

        try {
            expect(getOrbit()).toBeInTheDocument();
            act(() => vi.advanceTimersByTime(9_999));
            expect(getOrbit()).toBeInTheDocument();

            rerender(<GameOverviewModal {...baseProps} teams={[teams[0], { ...teams[1], current_score: 130 }]} />);
            expect(getOrbit()).toBeInTheDocument();
            act(() => vi.advanceTimersByTime(9_999));
            expect(getOrbit()).toBeInTheDocument();
            act(() => vi.advanceTimersByTime(1));
            expect(getOrbit()).not.toBeInTheDocument();

            rerender(<GameOverviewModal {...baseProps} isOpen={false} />);
            rerender(<GameOverviewModal {...baseProps} />);
            expect(getOrbit()).toBeInTheDocument();
        } finally {
            unmount();
            vi.useRealTimers();
        }
    });

    it('restarts the spin timer when an in-progress round score changes', () => {
        vi.useFakeTimers();
        const inProgressRound = {
            round_number: 4,
            scores: [{ team_id: 1, points: 10 }, { team_id: 2, points: 0 }],
        };
        const { rerender, unmount } = render(
            <GameOverviewModal {...baseProps} inProgressRound={inProgressRound} />,
        );
        const getOrbit = () => document.querySelector('[aria-hidden="true"] .animate-card-orbit');

        try {
            act(() => vi.advanceTimersByTime(9_000));
            rerender(
                <GameOverviewModal
                    {...baseProps}
                    inProgressRound={{
                        ...inProgressRound,
                        scores: [{ team_id: 1, points: 20 }, { team_id: 2, points: 0 }],
                    }}
                />,
            );

            act(() => vi.advanceTimersByTime(9_999));
            expect(getOrbit()).toBeInTheDocument();
            act(() => vi.advanceTimersByTime(1));
            expect(getOrbit()).not.toBeInTheDocument();
        } finally {
            unmount();
            vi.useRealTimers();
        }
    });

    it('renders both teams scores when open', () => {
        render(<GameOverviewModal {...baseProps} />);

        expect(screen.getByText('Red Team')).toBeInTheDocument();
        expect(screen.getByText('Blue Team')).toBeInTheDocument();
        expect(screen.getByText('350')).toBeInTheDocument();
        expect(screen.getByText('120')).toBeInTheDocument();
    });

    it('places the responsive score difference between the team cards and updates it with scores', () => {
        const { rerender } = render(<GameOverviewModal {...baseProps} />);
        const scoreSection = screen.getByRole('region', { name: 'Team scores' });
        const difference = within(scoreSection).getByRole('generic', { name: 'Score difference' });

        expect(difference).toHaveTextContent('230');
        expect(difference.previousElementSibling).toHaveTextContent('Red Team');
        expect(difference.nextElementSibling).toHaveTextContent('Blue Team');
        expect(difference.parentElement).toHaveClass('grid-cols-1', 'sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]');

        rerender(<GameOverviewModal {...baseProps} teams={[teams[0], { ...teams[1], current_score: 500 }]} />);
        expect(difference).toHaveTextContent('150');
        expect(within(difference).getByText('Blue Team leads')).toBeInTheDocument();
    });

    it('does not show a score difference without exactly two teams', () => {
        const { rerender } = render(<GameOverviewModal {...baseProps} teams={[teams[0]]} />);
        expect(screen.queryByRole('generic', { name: 'Score difference' })).not.toBeInTheDocument();

        rerender(<GameOverviewModal {...baseProps} teams={[]} />);
        expect(screen.queryByRole('generic', { name: 'Score difference' })).not.toBeInTheDocument();
    });

    it('shows remaining points to target while in progress', () => {
        render(<GameOverviewModal {...baseProps} />);

        expect(screen.getByText('150 to target')).toBeInTheDocument();
        expect(screen.getByText('380 to target')).toBeInTheDocument();
    });

    it('shows a winner badge for the leading team once the game is finished', () => {
        render(
            <GameOverviewModal
                {...baseProps}
                selectedGame={{ status: 'finished', target_points: 500, current_round_number: 5 }}
            />,
        );

        expect(screen.getByText('Winner')).toBeInTheDocument();
    });

    it('shows a winner badge for the authoritative winning_team_id even when scores tie', () => {
        // The backend resolves ties deterministically via RoundService::resolveWinner, so the
        // badge must trust winning_team_id rather than only comparing current_score values.
        render(
            <GameOverviewModal
                {...baseProps}
                teams={[
                    { id: 1, name: 'Red Team', current_score: 500 },
                    { id: 2, name: 'Blue Team', current_score: 500 },
                ]}
                selectedGame={{
                    status: 'finished',
                    target_points: 500,
                    current_round_number: 5,
                    winning_team_id: 2,
                }}
            />,
        );

        expect(screen.getAllByText('Winner')).toHaveLength(1);
        const blueTeamCard = screen.getByText('Blue Team').closest('div');
        expect(within(blueTeamCard).getByText('Winner')).toBeInTheDocument();
    });

    it('falls back to comparing scores when winning_team_id is absent on a legacy payload', () => {
        render(
            <GameOverviewModal
                {...baseProps}
                selectedGame={{ status: 'finished', target_points: 500, current_round_number: 5, winning_team_id: null }}
            />,
        );

        expect(screen.getByText('Winner')).toBeInTheDocument();
    });

    it('shows current round, rounds played, and target points', () => {
        render(<GameOverviewModal {...baseProps} />);

        expect(screen.getByText('Current Round')).toBeInTheDocument();
        expect(screen.getByText('4')).toBeInTheDocument(); // active round = current_round_number + 1 while in progress
        expect(screen.getByText('Rounds Played')).toBeInTheDocument();
        expect(screen.getByText('500')).toBeInTheDocument();
    });

    it('shows the most recently recorded round breakdown', () => {
        render(<GameOverviewModal {...baseProps} />);

        expect(screen.getByText('Last recorded round (3)')).toBeInTheDocument();
        expect(screen.getByText('Red Team: 80')).toBeInTheDocument();
        expect(screen.getByText('Blue Team: 20')).toBeInTheDocument();
    });

    it('shows a round-in-progress card below the last recorded round when provided', () => {
        render(
            <GameOverviewModal
                {...baseProps}
                inProgressRound={{
                    round_number: 4,
                    scores: [{ team_id: 1, points: 50 }, { team_id: 2, points: 0 }],
                }}
            />,
        );

        expect(screen.getByText('Round 4 in progress')).toBeInTheDocument();
        expect(screen.getByText('Red Team: 50')).toBeInTheDocument();
        expect(screen.getByText('Blue Team: 0')).toBeInTheDocument();
    });

    it('does not show a round-in-progress card when none is provided', () => {
        render(<GameOverviewModal {...baseProps} inProgressRound={null} />);

        expect(screen.queryByText(/^Round \d+ in progress$/)).not.toBeInTheDocument();
    });

    it('calls onClose when the close button is clicked', () => {
        const onClose = vi.fn();
        render(<GameOverviewModal {...baseProps} onClose={onClose} />);

        const closeButton = screen.getByRole('button', { name: 'Close' });
        const decoration = closeButton.previousElementSibling;
        expect(decoration).toHaveAttribute('aria-hidden', 'true');
        expect(decoration.querySelector('.animate-card-orbit')).toBeInTheDocument();
        expect(screen.queryByRole('status')).not.toBeInTheDocument();

        fireEvent.click(closeButton);

        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('shows a wake-lock warning in the overview when provided', () => {
        const { rerender } = render(<GameOverviewModal {...baseProps} wakeLockWarning="Screen awake unavailable." />);

        expect(screen.getByRole('status')).toHaveTextContent('Screen awake unavailable.');
        rerender(<GameOverviewModal {...baseProps} wakeLockWarning="" />);
        expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it('renders gracefully with no teams or rounds yet', () => {
        render(<GameOverviewModal isOpen onClose={vi.fn()} rounds={[]} selectedGame={null} teams={[]} totalRounds={0} />);

        expect(screen.getByText('No teams yet.')).toBeInTheDocument();
        expect(screen.queryByText(/Last recorded round/)).not.toBeInTheDocument();
    });
});
