import '@testing-library/jest-dom/vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import api from '@/api/client';
import PlayerOrderCard from '@/Components/PlayerOrderCard';

vi.mock('@/api/client', () => ({
    default: {
        get: vi.fn(),
        post: vi.fn(),
        put: vi.fn(),
        delete: vi.fn(),
    },
}));

const selectedGame = { id: 5, name: 'Friday Table', target_points: 2000, status: 'in_progress' };
const selectedGameCreator = { ...selectedGame, user_role: 'creator' };
const selectedGameViewer = { ...selectedGame, user_role: 'viewer' };

const makeGameSummary = (teams = [], overrides = {}) => ({
    game: {
        id: 5,
        name: 'Friday Table',
        target_points: 2000,
        status: 'in_progress',
        current_round_number: 0,
        initial_shuffler_seat_number: null,
        ...(overrides.game ?? {}),
    },
    teams,
    rounds: overrides.rounds ?? [],
    round_roles: overrides.round_roles ?? [],
});

const makeTeam = (id, name, players = []) => ({
    id,
    name,
    current_score: 0,
    players,
});

describe('PlayerOrderCard', () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    it('renders nothing when no game is selected', () => {
        const { container } = render(
            <PlayerOrderCard teams={[]} gameSummary={null} selectedGame={null} />,
        );

        expect(container.firstChild).toBeNull();
    });

    it('renders nothing when only one team exists', () => {
        const teams = [makeTeam(10, 'Team Alpha', [{ id: 1, user_id: null, display_name: 'Carlos' }])];
        const { container } = render(
            <PlayerOrderCard
                gameSummary={makeGameSummary(teams)}
                selectedGame={selectedGame}
                teams={teams}
            />,
        );

        expect(container.firstChild).toBeNull();
    });

    it('renders nothing when teams have mismatched player counts', () => {
        const teams = [
            makeTeam(10, 'Team Alpha', [{ id: 1, user_id: null, display_name: 'Carlos' }]),
            makeTeam(11, 'Team Beta', []),
        ];
        const { container } = render(
            <PlayerOrderCard
                gameSummary={makeGameSummary(teams)}
                selectedGame={selectedGame}
                teams={teams}
            />,
        );

        expect(container.firstChild).toBeNull();
    });

    it('renders nothing when the game is not in progress', () => {
        const finishedGame = { ...selectedGame, status: 'finished' };
        const teams = [
            makeTeam(10, 'Team Alpha', [{ id: 1, user_id: null, display_name: 'Carlos' }]),
            makeTeam(11, 'Team Beta', [{ id: 2, user_id: null, display_name: 'Bruno' }]),
        ];
        const { container } = render(
            <PlayerOrderCard
                gameSummary={makeGameSummary(teams)}
                selectedGame={finishedGame}
                teams={teams}
            />,
        );

        expect(container.firstChild).toBeNull();
    });

    it('shows cutter selector buttons even when players do not have seat numbers', () => {
        const teams = [
            makeTeam(10, 'Team Alpha', [{ id: 1, user_id: null, display_name: 'Carlos' }]),
            makeTeam(11, 'Team Beta', [{ id: 2, user_id: null, display_name: 'Bruno' }]),
        ];

        render(
            <PlayerOrderCard
                gameSummary={makeGameSummary(teams)}
                selectedGame={selectedGame}
                teams={teams}
            />,
        );

        expect(screen.getByText('Round 1 cutter')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Carlos' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Bruno' })).toBeInTheDocument();
    });

    it('sets the initial cutter from the UI', async () => {
        const teams = [
            makeTeam(10, 'Team Alpha', [
                { id: 1, user_id: null, display_name: 'Carlos', seat_number: 1 },
                { id: 3, user_id: null, display_name: 'Diana', seat_number: 3 },
            ]),
            makeTeam(11, 'Team Beta', [
                { id: 2, user_id: null, display_name: 'Bruno', seat_number: 2 },
                { id: 4, user_id: null, display_name: 'Elisa', seat_number: 4 },
            ]),
        ];

        api.put.mockResolvedValueOnce({
            data: {
                data: {
                    game: {
                        game: { id: 5, status: 'in_progress', current_round_number: 0, initial_shuffler_seat_number: 1 },
                        teams,
                        rounds: [],
                        round_roles: [
                            {
                                round_number: 1,
                                cutter: { player_id: 1, display_name: 'Carlos', seat_number: 1 },
                                dealer: { player_id: 2, display_name: 'Bruno', seat_number: 2 },
                                first_draw: { player_id: 3, display_name: 'Diana', seat_number: 3 },
                            },
                        ],
                    },
                },
            },
        });

        render(
            <PlayerOrderCard
                gameSummary={makeGameSummary(teams)}
                selectedGame={selectedGame}
                teams={teams}
            />,
        );

        expect(screen.getByText('Round 1 cutter')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Seat 1 · Carlos' }));

        await waitFor(() =>
            expect(api.put).toHaveBeenCalledWith('/games/5/shuffler', {
                player_id: 1,
            }),
        );
    });

    it('shows random cutter button only for creator before initial cutter assignment', () => {
        const teams = [
            makeTeam(10, 'Team Alpha', [{ id: 1, user_id: null, display_name: 'Carlos', seat_number: 1 }]),
            makeTeam(11, 'Team Beta', [{ id: 2, user_id: null, display_name: 'Bruno', seat_number: 2 }]),
        ];

        const { rerender } = render(
            <PlayerOrderCard
                gameSummary={makeGameSummary(teams)}
                selectedGame={selectedGameCreator}
                teams={teams}
            />,
        );

        expect(screen.getByRole('button', { name: 'Pick random cutter' })).toBeInTheDocument();

        rerender(
            <PlayerOrderCard
                gameSummary={makeGameSummary(teams, { game: { initial_shuffler_seat_number: 1 } })}
                selectedGame={selectedGameCreator}
                teams={teams}
            />,
        );

        expect(screen.queryByRole('button', { name: 'Pick random cutter' })).not.toBeInTheDocument();

        rerender(
            <PlayerOrderCard
                gameSummary={makeGameSummary(teams)}
                selectedGame={selectedGameViewer}
                teams={teams}
            />,
        );

        expect(screen.queryByRole('button', { name: 'Pick random cutter' })).not.toBeInTheDocument();
    });

    it('calls random shuffler endpoint when creator clicks random cutter button', async () => {
        const teams = [
            makeTeam(10, 'Team Alpha', [
                { id: 1, user_id: null, display_name: 'Carlos', seat_number: 1 },
                { id: 3, user_id: null, display_name: 'Diana', seat_number: 3 },
            ]),
            makeTeam(11, 'Team Beta', [
                { id: 2, user_id: null, display_name: 'Bruno', seat_number: 2 },
                { id: 4, user_id: null, display_name: 'Elisa', seat_number: 4 },
            ]),
        ];

        api.put.mockResolvedValueOnce({
            data: {
                data: {
                    game: {
                        game: { id: 5, status: 'in_progress', current_round_number: 0, initial_shuffler_seat_number: 2 },
                        teams,
                        rounds: [],
                        round_roles: [],
                    },
                },
            },
        });

        render(
            <PlayerOrderCard
                gameSummary={makeGameSummary(teams)}
                selectedGame={selectedGameCreator}
                teams={teams}
            />,
        );

        await userEvent.click(screen.getByRole('button', { name: 'Pick random cutter' }));

        await waitFor(() =>
            expect(api.put).toHaveBeenCalledWith('/games/5/shuffler/random'),
        );
    });

    it('shows round 1 role labels in selector chips when roles are available', () => {
        const teams = [
            makeTeam(10, 'Team Alpha', [
                { id: 1, user_id: null, display_name: 'Carlos', seat_number: 1 },
                { id: 3, user_id: null, display_name: 'Diana', seat_number: 3 },
            ]),
            makeTeam(11, 'Team Beta', [
                { id: 2, user_id: null, display_name: 'Bruno', seat_number: 2 },
                { id: 4, user_id: null, display_name: 'Elisa', seat_number: 4 },
            ]),
        ];

        const gameSummary = makeGameSummary(teams, {
            game: { current_round_number: 0, initial_shuffler_seat_number: 1 },
            round_roles: [
                {
                    round_number: 1,
                    cutter: { player_id: 1, display_name: 'Carlos', seat_number: 1 },
                    dealer: { player_id: 2, display_name: 'Bruno', seat_number: 2 },
                    first_draw: { player_id: 3, display_name: 'Diana', seat_number: 3 },
                },
            ],
        });

        render(<PlayerOrderCard gameSummary={gameSummary} selectedGame={selectedGame} teams={teams} />);

        expect(screen.getByText('Round 1 cutter')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Seat 1 · Carlos · Cutter' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Seat 2 · Bruno · Dealer' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Seat 3 · Diana · First Draw' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Seat 4 · Elisa' })).toBeInTheDocument();
    });

    it('shows round N player order heading and correct roles after a round is recorded', () => {
        const teams = [
            makeTeam(10, 'Team Alpha', [
                { id: 1, user_id: null, display_name: 'Carlos', seat_number: 1 },
                { id: 3, user_id: null, display_name: 'Diana', seat_number: 3 },
            ]),
            makeTeam(11, 'Team Beta', [
                { id: 2, user_id: null, display_name: 'Bruno', seat_number: 2 },
                { id: 4, user_id: null, display_name: 'Elisa', seat_number: 4 },
            ]),
        ];

        const gameSummary = makeGameSummary(teams, {
            game: { current_round_number: 1, initial_shuffler_seat_number: 1 },
            round_roles: [
                {
                    round_number: 1,
                    cutter: { player_id: 1, display_name: 'Carlos', seat_number: 1 },
                    dealer: { player_id: 2, display_name: 'Bruno', seat_number: 2 },
                    first_draw: { player_id: 3, display_name: 'Diana', seat_number: 3 },
                },
                {
                    round_number: 2,
                    cutter: { player_id: 2, display_name: 'Bruno', seat_number: 2 },
                    dealer: { player_id: 3, display_name: 'Diana', seat_number: 3 },
                    first_draw: { player_id: 4, display_name: 'Elisa', seat_number: 4 },
                },
            ],
        });

        render(<PlayerOrderCard gameSummary={gameSummary} selectedGame={selectedGame} teams={teams} />);

        expect(screen.getByText('Round 2 player order')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Seat 2 · Bruno · Cutter' })).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Seat 1 · Carlos · Cutter' })).not.toBeInTheDocument();
        expect(screen.queryByText('R1 Cutter')).not.toBeInTheDocument();
        expect(screen.queryByText('R2 Dealer')).not.toBeInTheDocument();
    });

    it('shows read-only player order selector for the next round and does not allow clicks', async () => {
        const teams = [
            makeTeam(10, 'Team Alpha', [
                { id: 1, user_id: null, display_name: 'Carlos', seat_number: 1 },
                { id: 3, user_id: null, display_name: 'Diana', seat_number: 3 },
            ]),
            makeTeam(11, 'Team Beta', [
                { id: 2, user_id: null, display_name: 'Bruno', seat_number: 2 },
                { id: 4, user_id: null, display_name: 'Elisa', seat_number: 4 },
            ]),
        ];

        const gameSummary = makeGameSummary(teams, {
            game: { current_round_number: 1, initial_shuffler_seat_number: 1 },
            round_roles: [
                {
                    round_number: 1,
                    cutter: { player_id: 1, display_name: 'Carlos', seat_number: 1 },
                    dealer: { player_id: 2, display_name: 'Bruno', seat_number: 2 },
                    first_draw: { player_id: 3, display_name: 'Diana', seat_number: 3 },
                },
                {
                    round_number: 2,
                    cutter: { player_id: 2, display_name: 'Bruno', seat_number: 2 },
                    dealer: { player_id: 3, display_name: 'Diana', seat_number: 3 },
                    first_draw: { player_id: 4, display_name: 'Elisa', seat_number: 4 },
                },
            ],
        });

        render(<PlayerOrderCard gameSummary={gameSummary} selectedGame={selectedGame} teams={teams} />);

        expect(screen.getByText('Round 2 player order')).toBeInTheDocument();
        expect(screen.getByText('These are the players roles for this round.')).toBeInTheDocument();

        const brunoChip = screen.getByRole('button', { name: 'Seat 2 · Bruno · Cutter' });
        const dianaChip = screen.getByRole('button', { name: 'Seat 3 · Diana · Dealer' });
        const elisaChip = screen.getByRole('button', { name: 'Seat 4 · Elisa · First Draw' });
        const carlosChip = screen.getByRole('button', { name: 'Seat 1 · Carlos' });

        expect(brunoChip).toBeDisabled();
        expect(dianaChip).toBeDisabled();
        expect(elisaChip).toBeDisabled();
        expect(carlosChip).toBeDisabled();
        expect(brunoChip).toHaveClass('bg-blue-100');
        expect(dianaChip).toHaveClass('bg-amber-100');
        expect(elisaChip).toHaveClass('bg-green-100');
        expect(carlosChip).toHaveClass('bg-white');

        await userEvent.click(brunoChip);
        expect(api.put).not.toHaveBeenCalled();
    });

    it('shows "Add at least one player" message when no candidates exist', () => {
        const teams = [
            makeTeam(10, 'Team Alpha', []),
            makeTeam(11, 'Team Beta', []),
        ];

        render(
            <PlayerOrderCard
                gameSummary={makeGameSummary(teams)}
                selectedGame={selectedGame}
                teams={teams}
            />,
        );

        expect(screen.getByText('Add at least one player to assign the initial cutter.')).toBeInTheDocument();
    });

    it('toggles the current seating diagram and updates it with new round data', async () => {
        const teams = [
            makeTeam(10, 'Team Alpha', [{ id: 1, display_name: 'Carlos', seat_number: 1 }]),
            makeTeam(11, 'Team Beta', [{ id: 2, display_name: 'Bruno', seat_number: 2 }]),
        ];
        const roles = [
            { round_number: 1, cutter: { player_id: 1 } },
            { round_number: 2, dealer: { player_id: 2 } },
        ];
        const { rerender } = render(
            <PlayerOrderCard
                gameSummary={makeGameSummary(teams, { round_roles: roles })}
                selectedGame={selectedGameViewer}
                teams={teams}
            />,
        );

        const toggle = screen.getByRole('button', { name: 'Table seating' });
        expect(toggle).toHaveAttribute('aria-expanded', 'true');
        const panel = document.getElementById(toggle.getAttribute('aria-controls'));
        expect(within(panel).getByText('Round 1 — Seating & Roles')).toBeInTheDocument();
        expect(within(panel).getByText('#1')).toBeInTheDocument();
        expect(within(panel).getByText('Carlos')).toBeInTheDocument();
        expect(within(panel).getByText('Cutter')).toBeInTheDocument();

        const updatedTeams = [
            makeTeam(10, 'Team Alpha', [{ id: 1, display_name: 'Carlos', seat_number: 2 }]),
            makeTeam(11, 'Team Beta', [{ id: 2, display_name: 'Bruno', seat_number: 1 }]),
        ];
        rerender(
            <PlayerOrderCard
                gameSummary={makeGameSummary(updatedTeams, { game: { current_round_number: 1 }, round_roles: roles })}
                selectedGame={selectedGameViewer}
                teams={updatedTeams}
            />,
        );
        expect(within(panel).getByText('Round 2 — Seating & Roles')).toBeInTheDocument();
        expect(within(panel).getByText('Dealer')).toBeInTheDocument();
        expect(within(panel).queryByText('Cutter')).not.toBeInTheDocument();
        expect(within(panel).getByText('Bruno').previousSibling).toHaveTextContent('#1');

        await userEvent.click(toggle);
        expect(toggle).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByText('Round 2 — Seating & Roles')).not.toBeInTheDocument();

        await userEvent.click(toggle);
        expect(toggle).toHaveAttribute('aria-expanded', 'true');
        expect(within(panel).getByText('Round 2 — Seating & Roles')).toBeInTheDocument();
    });

    it('shows the empty seating state when no players have seats', () => {
        const teams = [
            makeTeam(10, 'Team Alpha', [{ id: 1, display_name: 'Carlos' }]),
            makeTeam(11, 'Team Beta', [{ id: 2, display_name: 'Bruno' }]),
        ];
        render(<PlayerOrderCard gameSummary={makeGameSummary(teams)} selectedGame={selectedGame} teams={teams} />);

        expect(screen.getByText('No seated players')).toBeInTheDocument();
    });

    it('renders a collapse button in the header on mobile', () => {
        const teams = [
            makeTeam(10, 'Team Alpha', [{ id: 1, user_id: null, display_name: 'Carlos', seat_number: 1 }]),
            makeTeam(11, 'Team Beta', [{ id: 2, user_id: null, display_name: 'Bruno', seat_number: 2 }]),
        ];

        render(
            <PlayerOrderCard
                gameSummary={makeGameSummary(teams)}
                selectedGame={selectedGame}
                teams={teams}
            />,
        );

        const collapseBtn = screen.getByRole('button', { name: 'Collapse player order' });
        expect(collapseBtn).toBeInTheDocument();
        expect(collapseBtn).toHaveAttribute('aria-expanded', 'true');
    });

    it('collapses only the header while keeping player badges and seating independent', async () => {
        const teams = [
            makeTeam(10, 'Team Alpha', [{ id: 1, user_id: null, display_name: 'Carlos', seat_number: 1 }]),
            makeTeam(11, 'Team Beta', [{ id: 2, user_id: null, display_name: 'Bruno', seat_number: 2 }]),
        ];

        render(
            <PlayerOrderCard
                gameSummary={makeGameSummary(teams)}
                selectedGame={selectedGameCreator}
                teams={teams}
            />,
        );

        expect(screen.getByRole('button', { name: 'Seat 1 · Carlos' })).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Collapse player order' }));

        expect(screen.getByText('Player Order')).toBeInTheDocument();
        expect(screen.queryByText('Round 1 cutter')).not.toBeInTheDocument();
        expect(screen.queryByText('Choose who cuts in round 1. Dealer and first draw are assigned to the next sequential seats.')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Seat 1 · Carlos' })).toBeEnabled();
        expect(screen.getByRole('button', { name: 'Seat 2 · Bruno' })).toBeEnabled();
        expect(screen.getByRole('button', { name: 'Pick random cutter' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Table seating' })).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByText('Round 1 — Seating & Roles')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Expand player order' })).toHaveAttribute('aria-expanded', 'false');

        await userEvent.click(screen.getByRole('button', { name: 'Table seating' }));
        expect(screen.queryByText('Round 1 — Seating & Roles')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Seat 1 · Carlos' })).toBeEnabled();

        await userEvent.click(screen.getByRole('button', { name: 'Expand player order' }));
        expect(screen.getByText('Round 1 cutter')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Table seating' })).toHaveAttribute('aria-expanded', 'false');

        await userEvent.click(screen.getByRole('button', { name: 'Collapse player order' }));
        expect(screen.getByRole('button', { name: 'Table seating' })).toHaveAttribute('aria-expanded', 'false');
        await userEvent.click(screen.getByRole('button', { name: 'Table seating' }));
        expect(screen.getByText('Round 1 — Seating & Roles')).toBeInTheDocument();
        expect(screen.queryByText('Round 1 cutter')).not.toBeInTheDocument();
    });

    it('hides the later-round heading and description when collapsed', async () => {
        const teams = [
            makeTeam(10, 'Team Alpha', [{ id: 1, user_id: null, display_name: 'Carlos', seat_number: 1 }]),
            makeTeam(11, 'Team Beta', [{ id: 2, user_id: null, display_name: 'Bruno', seat_number: 2 }]),
        ];

        render(
            <PlayerOrderCard
                gameSummary={makeGameSummary(teams, { game: { current_round_number: 1 } })}
                selectedGame={selectedGame}
                teams={teams}
            />,
        );

        await userEvent.click(screen.getByRole('button', { name: 'Collapse player order' }));

        expect(screen.getByText('Player Order')).toBeInTheDocument();
        expect(screen.queryByText('Round 2 player order')).not.toBeInTheDocument();
        expect(screen.queryByText('These are the players roles for this round.')).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Expand player order' }));

        expect(screen.getByText('Round 2 player order')).toBeInTheDocument();
        expect(screen.getByText('These are the players roles for this round.')).toBeInTheDocument();
    });

    it('disables all cutter chip buttons when the user is a viewer (even on round 1)', async () => {
        const viewerGame = { ...selectedGame, user_role: 'viewer' };
        const teams = [
            makeTeam(10, 'Team Alpha', [
                { id: 1, user_id: null, display_name: 'Carlos', seat_number: 1 },
                { id: 3, user_id: null, display_name: 'Diana', seat_number: 3 },
            ]),
            makeTeam(11, 'Team Beta', [
                { id: 2, user_id: null, display_name: 'Bruno', seat_number: 2 },
                { id: 4, user_id: null, display_name: 'Elisa', seat_number: 4 },
            ]),
        ];

        render(
            <PlayerOrderCard
                gameSummary={makeGameSummary(teams)}
                selectedGame={viewerGame}
                teams={teams}
            />,
        );

        expect(screen.getByText('Round 1 cutter')).toBeInTheDocument();

        const chips = screen.getAllByRole('button', { name: /Seat/ });
        chips.forEach((chip) => expect(chip).toBeDisabled());

        await userEvent.click(chips[0]);
        expect(api.put).not.toHaveBeenCalled();
    });

    it('expands the header again when the collapse button is clicked a second time', async () => {
        const teams = [
            makeTeam(10, 'Team Alpha', [{ id: 1, user_id: null, display_name: 'Carlos', seat_number: 1 }]),
            makeTeam(11, 'Team Beta', [{ id: 2, user_id: null, display_name: 'Bruno', seat_number: 2 }]),
        ];

        render(
            <PlayerOrderCard
                gameSummary={makeGameSummary(teams)}
                selectedGame={selectedGame}
                teams={teams}
            />,
        );

        await userEvent.click(screen.getByRole('button', { name: 'Collapse player order' }));
        expect(screen.getByRole('button', { name: 'Seat 1 · Carlos' })).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Expand player order' }));
        expect(screen.getByRole('button', { name: 'Seat 1 · Carlos' })).toBeInTheDocument();
        expect(screen.getByText('Round 1 cutter')).toBeInTheDocument();
        expect(screen.getByText('Choose who cuts in round 1. Dealer and first draw are assigned to the next sequential seats.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Collapse player order' })).toHaveAttribute('aria-expanded', 'true');
    });

    it('exposes the outer section element through sectionRef and clears it when unavailable', () => {
        const teams = [
            makeTeam(10, 'Team Alpha', [{ id: 1, user_id: null, display_name: 'Carlos', seat_number: 1 }]),
            makeTeam(11, 'Team Beta', [{ id: 2, user_id: null, display_name: 'Bruno', seat_number: 2 }]),
        ];
        const sectionRef = vi.fn();

        const { rerender } = render(
            <PlayerOrderCard
                gameSummary={makeGameSummary(teams)}
                sectionRef={sectionRef}
                selectedGame={selectedGame}
                teams={teams}
            />,
        );

        expect(sectionRef).toHaveBeenLastCalledWith(screen.getByLabelText('Round player order'));

        rerender(
            <PlayerOrderCard gameSummary={null} sectionRef={sectionRef} selectedGame={null} teams={[]} />,
        );

        expect(sectionRef).toHaveBeenLastCalledWith(null);
    });
});
