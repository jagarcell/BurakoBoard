import CardSpinner from '@/Components/CardSpinner';
import Modal from '@/Components/Modal';
import ScoreDifference from '@/Components/ScoreDifference';
import SecondaryButton from '@/Components/SecondaryButton';
import { Fragment, useEffect, useRef, useState } from 'react';

const ROUND_ROLE_LABELS = {
    cutter: 'Cutter',
    dealer: 'Dealer',
    first_draw: 'First Draw',
};

const ROUND_ROLE_CHIP_COLORS = {
    Cutter: 'border-blue-200 bg-blue-100 text-blue-700 dark:border-blue-700 dark:bg-blue-900 dark:text-blue-300',
    Dealer: 'border-amber-200 bg-amber-100 text-amber-700 dark:border-amber-700 dark:bg-amber-900 dark:text-amber-300',
    'First Draw': 'border-green-200 bg-green-100 text-green-700 dark:border-green-700 dark:bg-green-900 dark:text-green-300',
};

/**
 * Derives the Tailwind background/text classes for a team's score pill, reusing the same
 * color-coding convention as RoundsCard/RematchHistoryModal: negative → red, zero → bisque/green,
 * trailing-but-positive → yellow, otherwise → green.
 *
 * @param {number}      score      This team's current score.
 * @param {number|null} otherScore The other team's current score, or null when unavailable.
 * @return {string} Tailwind class string.
 */
function scoreChipCls(score, otherScore) {
    if (score < 0) return 'bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-300';
    if (score === 0) return 'bg-[bisque] dark:bg-green-900 text-green-700 dark:text-green-300';
    const bothPositive = otherScore !== null && otherScore > 0;
    if (bothPositive && score < otherScore) return 'bg-yellow-100 dark:bg-yellow-900 text-yellow-800 dark:text-yellow-300';
    return 'bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-300';
}

/**
 * GameOverviewModal
 *
 * A full-viewport modal summarizing the current game at a glance: both teams' scores side by
 * side, and the current round's recorded per-team points, including any round currently being
 * scored.
 *
 * @param {Object} props
 * @param {boolean} props.isOpen                 - Whether the modal is visible.
 * @param {() => void} props.onClose             - Called when the user closes the modal.
 * @param {Array<{id:number, name:string, current_score:number, players?:Array<{id:number, display_name:string, seat_number?:number|null}>}>} [props.teams]
 *        - The game's teams and their players.
 * @param {{name?:string, status?:string, target_points?:number|null}|null} [props.selectedGame]
 *        - The currently selected game, used for its name, status, and target points.
 * @param {Array<{round_number:number, scores:Array<{team_id:number, points:number}>}>} [props.rounds]
 *        - Loaded rounds, oldest first; the last entry is the most recently recorded round.
 * @param {Array<{round_number:number, cutter?:Object, dealer?:Object, first_draw?:Object}>} [props.roundRoles]
 *        - Role assignments for each round, ordered by round number.
 * @param {{round_number:number, scores:Array<{team_id:number, points:number, accomplishments?:Array<{label:string, count:number}>}>}|null} [props.inProgressRound]
 *        - The round currently being scored (not yet submitted), as reported live by RoundsCard, or
 *          null when there is none to show.
 * @param {string} [props.wakeLockWarning]        - Warning when the screen cannot be kept awake.
 * @return {JSX.Element}
 *
 * Logic: Derives a winner for finished games from the authoritative `selectedGame.winning_team_id`
 * (falling back to a score comparison only for legacy payloads that omit it, e.g. a tie that the
 * backend still resolved deterministically via `RoundService::resolveWinner`), orders all players
 * by seat, and looks up the active and most recent round data. All content lives in a single
 * scrollable body inside a full-screen `Modal` so it always fits the viewport regardless of device
 * size.
 */
export default function GameOverviewModal({ isOpen, onClose, teams = [], selectedGame = null, rounds = [], roundRoles = [], inProgressRound = null, wakeLockWarning = '' }) {
    const [isDeckSpinning, setIsDeckSpinning] = useState(false);
    const [isRoundDetailsOpen, setIsRoundDetailsOpen] = useState(true);
    const hasMountedRoundDetailsRef = useRef(false);
    const previousOverviewOpenRef = useRef(isOpen);
    const previousGameIdRef = useRef(selectedGame?.id ?? null);
    const previousLastRoundNumberRef = useRef(null);
    const previousAccomplishmentCountsRef = useRef(new Map());
    const scoreSnapshot = [
        teams.map(({ id, current_score }) => `${id}:${current_score}`).join('|'),
        inProgressRound?.scores?.map(({ team_id, points, accomplishments = [] }) =>
            `${team_id}:${points}:${accomplishments.map(({ label, count }) => `${label}:${count}`).join(',')}`,
        ).join('|') ?? '',
    ].join('::');
    const hasTwoTeams = teams.length === 2;
    const winnerTeamId =
        selectedGame?.status === 'finished' && hasTwoTeams
            ? (selectedGame?.winning_team_id
                ?? (teams[0].current_score !== teams[1].current_score
                    ? (teams[0].current_score > teams[1].current_score ? teams[0].id : teams[1].id)
                    : null))
            : null;

    const lastCompletedRoundNumber = Number(selectedGame?.current_round_number ?? 0);
    const activeRoundNumber = selectedGame?.status === 'in_progress'
        ? lastCompletedRoundNumber + 1
        : lastCompletedRoundNumber;
    const currentRoundRoles = roundRoles.find(
        (roundRole) => Number(roundRole.round_number) === activeRoundNumber,
    ) ?? null;
    const orderedPlayers = teams
        .flatMap((team) => Array.isArray(team.players) ? team.players : [])
        .sort((firstPlayer, secondPlayer) => {
            if (firstPlayer.seat_number == null && secondPlayer.seat_number == null) {
                return firstPlayer.id - secondPlayer.id;
            }
            if (firstPlayer.seat_number == null) return 1;
            if (secondPlayer.seat_number == null) return -1;
            return firstPlayer.seat_number - secondPlayer.seat_number;
        });
    const playerRoleById = Object.entries(ROUND_ROLE_LABELS).reduce((roles, [roleKey, roleLabel]) => {
        const playerId = currentRoundRoles?.[roleKey]?.player_id;
        if (playerId != null) {
            roles[playerId] = roleLabel;
        }
        return roles;
    }, {});
    const lastRound = rounds.length > 0 ? rounds[rounds.length - 1] : null;
    const targetPoints = selectedGame?.target_points ?? null;

    useEffect(() => {
        const currentGameId = selectedGame?.id ?? null;
        const currentLastRoundNumber = lastRound?.round_number ?? null;
        const currentAccomplishmentCounts = new Map();

        inProgressRound?.scores?.forEach((teamScore) => {
            teamScore.accomplishments?.forEach(({ label, count }) => {
                const key = `${teamScore.team_id}:${label}`;
                currentAccomplishmentCounts.set(
                    key,
                    (currentAccomplishmentCounts.get(key) ?? 0) + count,
                );
            });
        });

        if (!hasMountedRoundDetailsRef.current) {
            hasMountedRoundDetailsRef.current = true;
        } else if (!isOpen) {
            // Keep the next open action authoritative and baseline changes made while hidden.
        } else if (!previousOverviewOpenRef.current || currentGameId !== previousGameIdRef.current) {
            setIsRoundDetailsOpen(true);
        } else if (
            currentLastRoundNumber !== null
            && (previousLastRoundNumberRef.current === null || currentLastRoundNumber > previousLastRoundNumberRef.current)
        ) {
            setIsRoundDetailsOpen(true);
        } else {
            const hasNewAccomplishment = [...currentAccomplishmentCounts].some(
                ([key, count]) => count > (previousAccomplishmentCountsRef.current.get(key) ?? 0),
            );

            if (hasNewAccomplishment) {
                setIsRoundDetailsOpen(false);
            }
        }

        previousOverviewOpenRef.current = isOpen;
        previousGameIdRef.current = currentGameId;
        previousLastRoundNumberRef.current = currentLastRoundNumber;
        previousAccomplishmentCountsRef.current = currentAccomplishmentCounts;
    }, [inProgressRound, isOpen, lastRound?.round_number, selectedGame?.id]);

    useEffect(() => {
        if (!isOpen) {
            setIsDeckSpinning(false);
            return;
        }

        setIsDeckSpinning(true);
        const timeoutId = window.setTimeout(() => setIsDeckSpinning(false), 10_000);

        return () => window.clearTimeout(timeoutId);
    }, [isOpen, scoreSnapshot]);

    return (
        <Modal maxWidth="full" onClose={onClose} show={isOpen}>
            <div className="flex h-full flex-col">
                <div className="flex shrink-0 items-center gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
                    <h3 className="shrink-0 text-sm font-semibold text-slate-900 dark:text-slate-100 sm:text-lg">Game Overview</h3>
                    <div className="min-w-0 flex-1 text-center">
                        {selectedGame?.name && (
                            <p className="truncate text-sm font-semibold text-slate-700 dark:text-slate-200 sm:text-lg" title={selectedGame.name}>
                                {selectedGame.name}
                            </p>
                        )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                        <div
                            aria-hidden="true"
                            className="[&_svg]:h-10 [&_svg]:w-10 motion-reduce:[&_.animate-card-orbit]:animate-none"
                        >
                            <CardSpinner animate={isDeckSpinning} message="" />
                        </div>
                        <SecondaryButton onClick={onClose} type="button">
                            Close
                        </SecondaryButton>
                    </div>
                </div>

                {wakeLockWarning && (
                    <p role="status" className="border-b border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
                        {wakeLockWarning}
                    </p>
                )}

                <div className="min-w-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
                    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-4">
                        <section aria-label="Current round statistics" className="min-w-0">
                            <details
                                className="mb-4 rounded-xl border border-slate-200 dark:border-slate-700"
                                open={isRoundDetailsOpen}
                            >
                                <summary
                                    className="cursor-pointer px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400"
                                    onClick={(event) => {
                                        event.preventDefault();
                                        setIsRoundDetailsOpen((previous) => !previous);
                                    }}
                                >
                                    ROUND STATISTICS
                                </summary>
                                <div className="px-3 pb-3">
                                    <div aria-label="Round order" className="rounded-xl border border-slate-200 p-3 dark:border-slate-700" role="group">
                                        <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                                            Round {activeRoundNumber > 0 ? activeRoundNumber : '—'} order
                                        </p>
                                        <ol aria-label="Players in round order" className="flex flex-wrap items-center gap-2">
                                            {orderedPlayers.map((player) => {
                                                const roleLabel = playerRoleById[player.id] ?? null;

                                                return (
                                                    <li
                                                        className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${
                                                            roleLabel
                                                                ? ROUND_ROLE_CHIP_COLORS[roleLabel]
                                                                : 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-700 dark:text-slate-200'
                                                        }`}
                                                        key={player.id}
                                                    >
                                                        {player.display_name}
                                                        {roleLabel ? ` · ${roleLabel}` : ''}
                                                    </li>
                                                );
                                            })}
                                        </ol>
                                    </div>

                                    {lastRound && (
                                        <div className="mt-4 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                                            <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                                                Last recorded round ({lastRound.round_number})
                                            </p>
                                            <div className="flex flex-wrap gap-2">
                                                {teams.map((team) => {
                                                    const teamScore = lastRound.scores?.find((s) => s.team_id === team.id) ?? null;

                                                    return (
                                                        <span
                                                            className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                                                            key={team.id}
                                                        >
                                                            {team.name}: {teamScore ? teamScore.points : 0}
                                                        </span>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </details>

                        </section>

                        {inProgressRound && (
                            <section aria-label="Round in progress" className="min-w-0">
                                <div
                                    aria-label={`ROUND ${inProgressRound.round_number} IN PROGRESS`}
                                    className="rounded-xl border border-blue-200 bg-blue-50/60 p-3 dark:border-blue-800 dark:bg-blue-900/20"
                                    role="group"
                                >
                                    <p className="mb-2 text-xs font-medium text-blue-700 dark:text-blue-300">
                                        ROUND {inProgressRound.round_number} IN PROGRESS
                                    </p>
                                    <div className="space-y-2" role="list">
                                        {teams.map((team) => {
                                            const teamScore = inProgressRound.scores?.find((s) => s.team_id === team.id) ?? null;
                                            const otherTeamScore = inProgressRound.scores?.find((s) => s.team_id !== team.id) ?? null;
                                            const teamScorePoints = teamScore?.points ?? 0;
                                            const accomplishments = teamScore?.accomplishments ?? [];

                                            return (
                                                <div
                                                    className={`flex min-w-0 flex-col gap-2 rounded-lg border p-2 sm:flex-row sm:items-center sm:justify-between ${
                                                        teamScorePoints < 0
                                                            ? 'border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-950/20'
                                                            : 'border-blue-100 bg-white/60 dark:border-blue-900 dark:bg-slate-900/20'
                                                    }`}
                                                    key={team.id}
                                                    role="listitem"
                                                >
                                                    <div className="flex min-w-0 flex-col items-start gap-1">
                                                        <span className="min-w-0 break-words text-sm font-semibold text-blue-900 dark:text-blue-100">
                                                            {team.name}
                                                        </span>
                                                        <span
                                                            aria-label={`${team.name} in-progress score`}
                                                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${scoreChipCls(teamScorePoints, otherTeamScore?.points ?? null)}`}
                                                        >
                                                            {teamScorePoints}
                                                        </span>
                                                    </div>
                                                    <div className="flex min-w-0 max-w-full flex-1 flex-wrap items-center justify-end gap-2">
                                                        {accomplishments.map(({ label, count }) => (
                                                            <span
                                                                aria-label={`${team.name} accomplishment: ${label}`}
                                                                className="inline-flex max-w-full items-center break-words rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-blue-700 ring-1 ring-inset ring-blue-200 dark:bg-slate-800 dark:text-blue-200 dark:ring-blue-800"
                                                                key={label}
                                                            >
                                                                {label}{count > 1 ? ` ×${count}` : ''}
                                                            </span>
                                                        ))}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </section>
                        )}

                        <section aria-label="Team scores" className="min-w-0">
                            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                                <h4 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                    Score
                                </h4>

                                {teams.length === 0 ? (
                                    <p className="text-sm text-slate-500 dark:text-slate-400">No teams yet.</p>
                                ) : (
                                    <div className={`grid grid-cols-1 gap-4 ${hasTwoTeams ? 'sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]' : 'sm:grid-cols-2'}`}>
                                        {teams.map((team, index) => {
                                            const otherTeam = teams[1 - index] ?? null;
                                            const remaining = targetPoints != null
                                                ? Math.max(0, targetPoints - team.current_score)
                                                : null;

                                            return (
                                                <Fragment key={team.id}>
                                                    <div
                                                        className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-center dark:border-slate-700"
                                                    >
                                                        <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                                                            {team.name}
                                                            {winnerTeamId === team.id && (
                                                                <span className="ml-2 inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-900 dark:text-amber-300">
                                                                    Winner
                                                                </span>
                                                            )}
                                                        </span>
                                                        <span
                                                            className={`inline-flex min-w-[3.5rem] items-center justify-center rounded-full px-4 py-1 text-2xl font-bold tabular-nums ${scoreChipCls(team.current_score, otherTeam?.current_score ?? null)}`}
                                                        >
                                                            {team.current_score}
                                                        </span>
                                                        {remaining !== null && selectedGame?.status === 'in_progress' && (
                                                            <span className="text-xs text-slate-500 dark:text-slate-400">
                                                                {remaining} to target
                                                            </span>
                                                        )}
                                                    </div>
                                                    {hasTwoTeams && index === 0 && (
                                                        <ScoreDifference firstTeam={teams[0]} radius="asymmetric" secondTeam={teams[1]} responsive />
                                                    )}
                                                </Fragment>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </section>
                    </div>
                </div>
            </div>
        </Modal>
    );
}
