import api from '@/api/client';
import { useId, useImperativeHandle, useState } from 'react';
import PlayerCircle from '@/Components/PlayerCircle';
import SectionIcon from '@/Components/SectionIcon';

/**
 * Tailwind colour classes for each round role chip, mirroring PlayerCircle's ROLE_COLORS.
 *
 * @type {Record<string, string>}
 */
const ROLE_CHIP_COLORS = {
    Cutter: 'bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-700',
    Dealer: 'bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-700',
    'First Draw': 'bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-300 border-green-200 dark:border-green-700',
};

/**
 * PlayerOrderCard
 *
 * Standalone card section that displays the round player order assignment panel.
 * For round 1 it allows picking the initial cutter; for subsequent rounds it
 * shows the assigned roles in read-only chip form.
 *
 * @param {Object}   props
 * @param {Object}   props.selectedGame   - The currently selected game object.
 * @param {Array}    props.teams          - Array of team objects (each with a `players` array).
 * @param {Object}   props.gameSummary    - Full game summary including round_roles and game meta.
 * @param {Function} props.onTeamsChange  - Callback invoked with (newTeams, newSummary) after
 *                                          the cutter is updated via the API.
 * @param {Function} [props.sectionRef]   - Ref callback attached to the outer section element,
 *                                          used by SectionNavigator to scroll here.
 * @param {Object}   [props.actionRef]    - Ref exposing an action to expand the card and seating.
 * @return {JSX.Element|null} The card section, or null when not applicable.
 *
 * Logic: Derives all display values (active round, cutter candidates, current roles) from the
 * received props and exposes an action to expand the card and seating panel. Renders a card
 * section matching the other board cards. Returns null when the game is not in progress,
 * when the two teams have different player counts, or when there is no active round to display.
 */
export default function PlayerOrderCard({ selectedGame, teams = [], gameSummary = null, onTeamsChange, sectionRef = null, actionRef = null }) {
    const [cutterError, setCutterError] = useState('');
    const [isPickingRandomCutter, setIsPickingRandomCutter] = useState(false);
    const [collapsed, setCollapsed] = useState(false);
    const [seatingOpen, setSeatingOpen] = useState(true);
    const seatingPanelId = useId();

    useImperativeHandle(actionRef, () => ({
        expand: () => {
            setCollapsed(false);
            setSeatingOpen(true);
        },
    }), []);

    const roundRoles = gameSummary?.round_roles ?? [];
    const lastCompletedRoundNumber = Number(
        gameSummary?.game?.current_round_number ?? selectedGame?.current_round_number ?? 0,
    );
    const initialCutterSeatNumber = gameSummary?.game?.initial_shuffler_seat_number ?? null;
    const isFirstRound = lastCompletedRoundNumber === 0;
    const activeRoundNumber = selectedGame?.status === 'in_progress'
        ? lastCompletedRoundNumber + 1
        : lastCompletedRoundNumber;

    const allSeatedPlayers = teams
        .flatMap((team) => team.players)
        .filter((player) => player.seat_number != null)
        .sort((a, b) => a.seat_number - b.seat_number);

    const allPlayers = teams
        .flatMap((team) => team.players)
        .sort((a, b) => a.id - b.id);

    const cutterCandidates = allSeatedPlayers.length > 0 ? allSeatedPlayers : allPlayers;

    const initialCutterPlayer =
        allSeatedPlayers.find((player) => player.seat_number === initialCutterSeatNumber) ?? null;

    const currentRoundRoles =
        roundRoles.find((roundRole) => Number(roundRole.round_number) === activeRoundNumber) ?? null;

    const isGameEditable = selectedGame?.status === 'in_progress';
    const isViewer = selectedGame?.user_role === 'viewer';
    const isCreator = selectedGame?.user_role === 'creator';
    const hasInitialCutter = initialCutterSeatNumber != null;
    const playerCountMismatch =
        teams.length === 2 && teams[0].players.length !== teams[1].players.length;

    const canShow =
        isGameEditable &&
        teams.length === 2 &&
        ! playerCountMismatch &&
        (isFirstRound || activeRoundNumber > 1);

    /**
     * Returns the role label for the given player in the active round.
     *
     * @param {number} playerId - The player's ID.
     * @return {string|null} Role label string, or null if the player has no role.
     *
     * Logic: Checks each role key of the current round's role object in priority order and
     * returns the matching human-readable label, or null when no match is found.
     */
    const getCurrentRoundRoleForPlayer = (playerId) => {
        if (! currentRoundRoles || activeRoundNumber <= 0) {
            return null;
        }

        if (currentRoundRoles.cutter?.player_id === playerId) return 'Cutter';
        if (currentRoundRoles.dealer?.player_id === playerId) return 'Dealer';
        if (currentRoundRoles.first_draw?.player_id === playerId) return 'First Draw';

        return null;
    };

    /**
     * Sends a PUT request to set the initial cutter for the game.
     *
     * @param {number} playerId - The ID of the player to designate as the initial cutter.
     * @return {Promise<void>}
     *
     * Logic: Calls the cutter API endpoint, then propagates the updated game summary to the
     * parent via onTeamsChange. On failure, extracts the first API error message and stores it
     * in local state for display.
     */
    const handleSetInitialCutter = async (playerId) => {
        try {
            const response = await api.put(`/games/${selectedGame.id}/shuffler`, {
                player_id: playerId,
            });

            const summary = response.data?.data?.game ?? {};
            const newTeams = summary.teams ?? [];
            onTeamsChange?.(newTeams, summary);
            setCutterError('');
        } catch (error) {
            const apiErrors = error.response?.data?.data?.errors ?? {};
            const firstApiError = Object.values(apiErrors).flat()[0];
            setCutterError(firstApiError || 'Unable to set the initial cutter right now.');
        }
    };

    /**
     * Sends a PUT request to randomly select and set the initial cutter.
     *
     * @return {Promise<void>}
     *
     * Logic: Calls the random-shuffler endpoint, then forwards the updated summary to the
     * parent via onTeamsChange so role chips and button visibility react immediately.
     */
    const handlePickRandomCutter = async () => {
        setIsPickingRandomCutter(true);

        try {
            const response = await api.put(`/games/${selectedGame.id}/shuffler/random`);

            const summary = response.data?.data?.game ?? {};
            const newTeams = summary.teams ?? [];
            onTeamsChange?.(newTeams, summary);
            setCutterError('');
        } catch (error) {
            const apiErrors = error.response?.data?.data?.errors ?? {};
            const firstApiError = Object.values(apiErrors).flat()[0];
            setCutterError(firstApiError || 'Unable to select the initial cutter right now.');
        } finally {
            setIsPickingRandomCutter(false);
        }
    };

    if (! canShow) {
        return null;
    }

    return (
        <section
            aria-label="Round player order"
            className="overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-[0_20px_60px_-45px_rgba(15,23,42,0.45)]"
            ref={sectionRef}
        >
            <div className="border-b border-slate-100 dark:border-slate-700 bg-[radial-gradient(circle_at_top_left,_rgba(99,102,241,0.14),_transparent_38%),linear-gradient(135deg,_#f8fafc_0%,_#ffffff_56%,_#eef2ff_100%)] dark:bg-none dark:bg-slate-800 px-6 py-6">
                <div className="flex items-start justify-between">
                    <div>
                        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.35em] text-slate-500 dark:text-slate-400">
                            <SectionIcon className="h-4 w-4" name="playerOrder" />
                            Player Order
                        </p>
                        {!collapsed && (
                            <>
                                <h3 className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100">
                                    {isFirstRound ? 'Round 1 cutter' : `Round ${activeRoundNumber} player order`}
                                </h3>
                                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                                    {isFirstRound
                                        ? 'Choose who cuts in round 1. Dealer and first draw are assigned to the next sequential seats.'
                                        : 'These are the players roles for this round.'}
                                </p>
                            </>
                        )}
                    </div>
                    <button
                        aria-expanded={!collapsed}
                        aria-label={collapsed ? 'Expand player order' : 'Collapse player order'}
                        className="inline-flex items-center justify-center rounded-full p-1 text-slate-400 transition-colors hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-700 dark:hover:text-slate-200"
                        onClick={() => setCollapsed((prev) => !prev)}
                        type="button"
                    >
                        <svg
                            aria-hidden="true"
                            className={`h-4 w-4 transition-transform duration-200 ${collapsed ? '-rotate-90' : 'rotate-0'}`}
                            fill="currentColor"
                            viewBox="0 0 20 20"
                        >
                            <path
                                clipRule="evenodd"
                                d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                                fillRule="evenodd"
                            />
                        </svg>
                    </button>
                </div>
            </div>

            {!collapsed && (<div className="px-6 py-5">
                {cutterCandidates.length > 0 ? (
                    <div className="space-y-3">
                        {isFirstRound && isCreator && !hasInitialCutter ? (
                            <div>
                                <button
                                    className="inline-flex items-center gap-2 rounded-xl border border-sky-200 dark:border-sky-700 bg-sky-50 dark:bg-sky-900 px-3 py-2 text-xs font-semibold uppercase tracking-[0.18em] text-sky-700 dark:text-sky-300 transition hover:bg-sky-100 dark:hover:bg-sky-900 disabled:cursor-not-allowed disabled:opacity-60"
                                    disabled={isPickingRandomCutter}
                                    onClick={handlePickRandomCutter}
                                    type="button"
                                >
                                    Pick random cutter
                                </button>
                            </div>
                        ) : null}

                        <div className="flex flex-wrap gap-2">
                        {cutterCandidates.map((player) => {
                            const currentRole = getCurrentRoundRoleForPlayer(player.id);
                            const isHighlightedPlayer = isFirstRound
                                ? currentRole === 'Cutter' || initialCutterPlayer?.id === player.id
                                : currentRole === 'Cutter';

                            return (
                                <button
                                    key={player.id}
                                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                                        currentRole
                                            ? ROLE_CHIP_COLORS[currentRole] ?? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                                            : isHighlightedPlayer
                                                ? ROLE_CHIP_COLORS.Cutter
                                                : 'border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300'
                                    } ${(isFirstRound && !isViewer) ? 'hover:border-blue-300 dark:hover:border-blue-700 hover:bg-blue-200 dark:hover:bg-blue-900' : 'cursor-default opacity-80'}`}
                                    disabled={! isFirstRound || isViewer}
                                    onClick={(isFirstRound && ! isViewer) ? () => handleSetInitialCutter(player.id) : undefined}
                                    type="button"
                                >
                                    {player.seat_number != null
                                        ? `Seat ${player.seat_number} · ${player.display_name}`
                                        : player.display_name}
                                    {currentRole ? ` · ${currentRole}` : ''}
                                </button>
                            );
                        })}
                        </div>
                    </div>
                ) : (
                    <p className="text-sm text-indigo-700 dark:text-indigo-300">
                        Add at least one player to assign the initial cutter.
                    </p>
                )}

                {isFirstRound && cutterError ? (
                    <p className="mt-2 text-sm text-red-600 dark:text-red-300">{cutterError}</p>
                ) : null}
            </div>)}

            {!collapsed && (<div className="border-t border-slate-100 dark:border-slate-700">
                <button
                    aria-controls={seatingPanelId}
                    aria-expanded={seatingOpen}
                    className="flex w-full items-center justify-between px-6 py-4 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700"
                    onClick={() => setSeatingOpen((open) => !open)}
                    type="button"
                >
                    <span>Table seating</span>
                    <svg
                        aria-hidden="true"
                        className={`h-4 w-4 transition-transform ${seatingOpen ? 'rotate-180' : ''}`}
                        fill="currentColor"
                        viewBox="0 0 20 20"
                    >
                        <path
                            clipRule="evenodd"
                            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                            fillRule="evenodd"
                        />
                    </svg>
                </button>
                <div id={seatingPanelId} hidden={!seatingOpen}>
                    {seatingOpen && (
                        <div className="px-3">
                            <PlayerCircle
                                players={allSeatedPlayers}
                                roundNumber={activeRoundNumber}
                                roundRoles={currentRoundRoles}
                            />
                        </div>
                    )}
                </div>
            </div>)}
        </section>
    );
}
