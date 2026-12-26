import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head, usePage } from '@inertiajs/react';
import api from '@/api/client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import GameCard from '@/Components/GameCard';
import GameOverviewButton from '@/Components/GameOverviewButton';
import GameOverviewModal from '@/Components/GameOverviewModal';
import PlayerOrderCard from '@/Components/PlayerOrderCard';
import RoundsCard from '@/Components/RoundsCard';
import SectionIcon from '@/Components/SectionIcon';
import SectionNavigator from '@/Components/SectionNavigator';
import TeamsCard from '@/Components/TeamsCard';
import useConfetti from '@/hooks/useConfetti';
import useWinnerSound from '@/hooks/useWinnerSound';
import useVisibilityRefresh from '@/hooks/useVisibilityRefresh';
import useEchoReconnect from '@/hooks/useEchoReconnect';
import useScreenWakeLock from '@/hooks/useScreenWakeLock';
import { isMobileDevice } from '@/utils/device';

export default function Dashboard() {
    const viewerId = usePage().props.auth.user.id;
    const [preselectedGameId] = useState(() => {
        const params = new URLSearchParams(window.location.search);
        return params.get('game') ?? null;
    });

    const [selectedGame, setSelectedGame] = useState(null);
    const [gameSummary, setGameSummary] = useState(null);
    const [scoreUpdate, setScoreUpdate] = useState(null);
    const [isFetching, setIsFetching] = useState(false);

    const [gameSection, setGameSection] = useState(null);
    const [teamsSection, setTeamsSection] = useState(null);
    const [playerOrderSection, setPlayerOrderSection] = useState(null);
    const playerOrderActionRef = useRef(null);
    const [roundsSection, setRoundsSection] = useState(null);
    const [historySection, setHistorySection] = useState(null);
    const [isOverviewOpen, setIsOverviewOpen] = useState(false);
    const [inProgressRound, setInProgressRound] = useState(null);
    const wakeLockUnavailable = useScreenWakeLock(Boolean(selectedGame));
    const wakeLockWarning = wakeLockUnavailable && !isMobileDevice()
        ? 'Unable to keep this screen awake. Check your browser or TV sleep and screensaver settings.'
        : '';

    const { unlock: unlockBadgeSound, play: playBadgeSound } = useWinnerSound();
    const { fire: fireConfetti, burst: burstConfetti } = useConfetti();

    const handleWinnerBadgeClick = useCallback(() => {
        unlockBadgeSound();
        playBadgeSound();
        burstConfetti();
    }, [unlockBadgeSound, playBadgeSound, burstConfetti]);

    const handleTeamsChange = useCallback((newTeams, nextSummary = null) => {
        if (nextSummary) {
            setGameSummary(nextSummary);

            return;
        }

        setGameSummary((prev) => (prev ? { ...prev, teams: newTeams } : prev));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- setGameSummary is a stable setter; no external deps needed
    }, []);

    const handleRoundRecorded = useCallback((updatedTeams, gameStatus, nextSummary = null) => {
        setScoreUpdate(updatedTeams);

        if (nextSummary) {
            setGameSummary(nextSummary);
        }

        if (gameStatus) {
            setSelectedGame((prev) => (prev ? { ...prev, status: gameStatus } : prev));
        }
        if (gameStatus === 'finished') {
            fireConfetti();
        }
    }, [fireConfetti]);

    useEffect(() => {
        if (! selectedGame) {
            setGameSummary(null);
            setScoreUpdate(null);
            setIsFetching(false);
            setIsOverviewOpen(false);

            return;
        }

        setIsFetching(true);
        let isActive = true;

        api
            .get(`/games/${selectedGame.id}`)
            .then((response) => {
                if (! isActive) return;

                const summary = response.data?.data?.game ?? {};
                const teams = summary.teams ?? [];

                setGameSummary({
                    game: summary.game ?? null,
                    teams,
                    rounds: summary.rounds ?? [],
                    round_roles: summary.round_roles ?? [],
                    total_rounds: summary.total_rounds ?? 0,
                    has_more_rounds: summary.has_more_rounds ?? false,
                });
                setIsFetching(false);
                setScoreUpdate(null);
            })
            .catch(() => {
                if (! isActive) return;

                setGameSummary({ game: null, teams: [], rounds: [], round_roles: [] });
                setIsFetching(false);
            });

        return () => {
            isActive = false;
        };
    }, [selectedGame?.id]);

    // Re-fetch the current game's summary when the user returns from a locked screen
    // or switches back to the tab, bridging any events missed while the page was hidden.
    const fetchGameSummary = useCallback(() => {
        if (! selectedGame?.id) return;

        setIsFetching(true);

        api
            .get(`/games/${selectedGame.id}`)
            .then((response) => {
                const summary = response.data?.data?.game ?? {};
                const teams = summary.teams ?? [];

                setGameSummary({
                    game: summary.game ?? null,
                    teams,
                    rounds: summary.rounds ?? [],
                    round_roles: summary.round_roles ?? [],
                    total_rounds: summary.total_rounds ?? 0,
                    has_more_rounds: summary.has_more_rounds ?? false,
                });

                if (summary.game?.status) {
                    setSelectedGame((prev) =>
                        prev ? { ...prev, status: summary.game.status, current_round_number: summary.game.current_round_number } : prev,
                    );
                }

                setIsFetching(false);
            })
            .catch(() => {
                setIsFetching(false);
            });
    }, [selectedGame?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- safe: setters are stable; selectedGame.id is the only value that determines which game to fetch

    useVisibilityRefresh(fetchGameSummary);
    // Re-fetch when the Pusher socket reconnects after an iOS background/foreground
    // cycle, closing the event gap between socket drop and socket restore.
    useEchoReconnect(fetchGameSummary);

    const initialTeams = useMemo(() => gameSummary?.teams ?? [], [gameSummary]);
    const initialRounds = useMemo(() => gameSummary?.rounds ?? [], [gameSummary]);
    const initialRoundRoles = useMemo(() => gameSummary?.round_roles ?? [], [gameSummary]);
    const initialTotalRounds = useMemo(() => gameSummary?.total_rounds ?? 0, [gameSummary]);
    const initialHasMoreRounds = useMemo(() => gameSummary?.has_more_rounds ?? false, [gameSummary]);

    // Subscribe to real-time game-state updates broadcast by other users in this game.
    // Covers team changes, player order changes, and new rounds recorded by co-players.
    useEffect(() => {
        if (! selectedGame?.id || typeof window === 'undefined' || ! window.Echo) return;

        const echo = window.Echo;

        echo.private(`game.${selectedGame.id}`)
            .listen('.game.updated', ({ game, teams, rounds, round_roles, total_rounds, has_more_rounds }) => {
                setGameSummary({ game, teams, rounds, round_roles, total_rounds: total_rounds ?? 0, has_more_rounds: has_more_rounds ?? false });
                if (game) {
                    setSelectedGame((prev) => {
                        if (prev && game.status === 'finished' && prev.status !== 'finished') {
                            fireConfetti();
                        }

                        return prev ? { ...prev, status: game.status, current_round_number: game.current_round_number } : prev;
                    });
                }
            });

        return () => {
            echo.leave(`game.${selectedGame.id}`);
        };
    }, [selectedGame?.id, fireConfetti]);

    const hasTwoTeams = useMemo(
        () => (gameSummary?.teams ?? []).length >= 2,
        [gameSummary],
    );

    const hasCutter = useMemo(
        () => (gameSummary?.game?.initial_shuffler_seat_number ?? null) !== null,
        [gameSummary],
    );

    return (
        <AuthenticatedLayout
            header={
                <h2 className="flex items-center gap-2 text-xl font-semibold leading-tight text-gray-800 dark:text-slate-100">
                    <SectionIcon name="home" />
                    Dashboard
                </h2>
            }
        >
            <Head title="Dashboard" />

            <div className="bg-slate-100 dark:bg-slate-900 py-12">
                <div className="mx-auto max-w-6xl space-y-6 px-4 sm:px-6 lg:px-8">
                    <GameCard
                        onGameSelect={setSelectedGame}
                        preselectedGameId={preselectedGameId}
                        sectionRef={setGameSection}
                        selectedGameStatus={selectedGame ? { id: selectedGame.id, status: selectedGame.status } : null}
                    />

                    {wakeLockWarning && (
                        <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200">
                            {wakeLockWarning}
                        </p>
                    )}

                    <TeamsCard
                        gameSummary={gameSummary}
                        initialTeams={initialTeams}
                        isFetching={isFetching}
                        onTeamsChange={handleTeamsChange}
                        onWinnerBadgeClick={handleWinnerBadgeClick}
                        scoreUpdate={scoreUpdate}
                        sectionRef={setTeamsSection}
                        selectedGame={selectedGame}
                    />

                    <PlayerOrderCard
                        actionRef={playerOrderActionRef}
                        gameSummary={gameSummary}
                        onTeamsChange={handleTeamsChange}
                        sectionRef={setPlayerOrderSection}
                        selectedGame={selectedGame}
                        teams={initialTeams}
                    />

                    <RoundsCard
                        viewerId={viewerId}
                        hasCutter={hasCutter}
                        hasTwoTeams={hasTwoTeams}
                        initialRounds={initialRounds}
                        initialHasMoreRounds={initialHasMoreRounds}
                        initialTotalRounds={initialTotalRounds}
                        roundRoles={initialRoundRoles}
                        historySectionRef={setHistorySection}
                        initialTeams={initialTeams}
                        isFetching={isFetching}
                        onInProgressRoundChange={setInProgressRound}
                        onRoundRecorded={handleRoundRecorded}
                        sectionRef={setRoundsSection}
                        selectedGame={selectedGame}
                    />
                </div>
            </div>

            <SectionNavigator
                sections={[
                    { name: 'home', label: 'Home', target: null },
                    { name: 'game', label: 'Game Hub', target: gameSection },
                    { name: 'teams', label: 'Teams', target: teamsSection },
                    { name: 'playerOrder', label: 'Player Order', target: playerOrderSection, onNavigate: () => playerOrderActionRef.current?.expand() },
                    { name: 'scoring', label: 'Rounds & Scoring', target: roundsSection },
                    { name: 'history', label: 'Round History', target: historySection },
                ]}
            />

            {selectedGame && (
                <GameOverviewButton onClick={() => setIsOverviewOpen(true)} />
            )}

            <GameOverviewModal
                isOpen={isOverviewOpen}
                inProgressRound={inProgressRound}
                onClose={() => setIsOverviewOpen(false)}
                rounds={initialRounds}
                selectedGame={gameSummary?.game ? { ...selectedGame, ...gameSummary.game } : selectedGame}
                teams={initialTeams}
                totalRounds={initialTotalRounds}
                wakeLockWarning={wakeLockWarning}
            />
        </AuthenticatedLayout>
    );
}
