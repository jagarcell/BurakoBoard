<?php

namespace App\Services;

use App\Enums\GameStatus;
use App\Enums\GameUserRole;
use App\Events\ScoringAlertsChanged;
use App\Repositories\GameRepository;
use App\Repositories\ScoringAlertRepository;
use App\Repositories\TeamRepository;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\QueryException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Throwable;

class ScoringAlertService
{
    /**
     * Construct the alert service.
     *
     * @param \App\Repositories\GameRepository $games Game access.
     * @param \App\Repositories\TeamRepository $teams Team access.
     * @param \App\Repositories\ScoringAlertRepository $alerts Alert access.
     * @return void
     * Logic: inject repositories for authorization and alert persistence.
     */
    public function __construct(
        private readonly GameRepository $games,
        private readonly TeamRepository $teams,
        private readonly ScoringAlertRepository $alerts,
    ) {}

    /**
     * List outstanding alerts for a game member.
     *
     * @param int $gameId Game identifier.
     * @param int $userId User identifier.
     * @return \Illuminate\Support\Collection Outstanding alerts.
     * Logic: reject nonmembers and pending invitees before loading alerts.
     */
    public function list(int $gameId, int $userId): Collection
    {
        $game = $this->games->getGameWithUserRole($gameId, $userId);
        if ($game->user_role === GameUserRole::PendingInvitee->value) {
            throw new AuthorizationException();
        }

        return $this->alerts->forGame($gameId);
    }

    /**
     * Create an alert for an active-round scoring input.
     *
     * @param int $gameId Game identifier.
     * @param int $userId Viewer identifier.
     * @param array<string, mixed> $data Validated input identity.
     * @return array{alert: \App\Models\ScoringAlert, broadcast_delivered: bool} Saved alert and broadcast outcome.
     * Logic: authorize the viewer, lock the game, validate the active round and persist the alert, reporting broadcast failures.
     */
    public function create(int $gameId, int $userId, array $data): array
    {
        $membership = $this->games->getGameWithUserRole($gameId, $userId);
        if ($membership->user_role !== GameUserRole::Viewer->value) {
            throw new AuthorizationException();
        }

        $this->teams->findTeamInGameOrFail($gameId, (int) $data['team_id']);
        $key = $data['input_key'];
        if (ctype_digit(explode(':', $key)[0]) && ! $this->alerts->elementExists((int) $key)) {
            throw ValidationException::withMessages(['input_key' => 'Unknown scoring input.']);
        }

        try {
            $alert = DB::transaction(function () use ($gameId, $userId, $data) {
                $game = $this->games->lockGameOrFail($gameId);
                if ($game->status !== GameStatus::InProgress || (int) $data['round_number'] !== (int) $game->current_round_number + 1) {
                    throw ValidationException::withMessages(['round_number' => 'This round is no longer active.']);
                }

                return $this->alerts->create([
                    'game_id' => $gameId,
                    'team_id' => (int) $data['team_id'],
                    'round_number' => (int) $data['round_number'],
                    'input_key' => $data['input_key'],
                    'viewer_id' => $userId,
                ]);
            });
        } catch (QueryException $e) {
            Log::error('Scoring alert transaction failed', ['game_id' => $gameId, 'user_id' => $userId, 'sql' => $e->getSql(), 'bindings' => $e->getBindings(), 'error' => $e->getMessage()]);
            throw $e;
        }

        $delivered = true;
        try {
            event(new ScoringAlertsChanged($gameId, $alert, []));
        } catch (Throwable $e) {
            Log::warning('Scoring alert broadcast failed', ['game_id' => $gameId, 'alert_id' => $alert->id, 'error' => $e->getMessage()]);
            $delivered = false;
        }

        return ['alert' => $alert, 'broadcast_delivered' => $delivered];
    }

    /**
     * Confirm that the host received outstanding alerts.
     *
     * @param int $gameId Game identifier.
     * @param int $userId Host identifier.
     * @param array<int, int> $ids Observed alert identifiers.
     * @return array{received_ids: array<int, int>, broadcast_delivered: bool} Receipt outcome.
     * Logic: persist receipt of outstanding alerts before broadcasting their identifiers.
     */
    public function receive(int $gameId, int $userId, array $ids): array
    {
        if (! $this->games->isGameCreator($gameId, $userId)) {
            throw new AuthorizationException();
        }

        try {
            $receivedIds = DB::transaction(fn () => $this->alerts->receiveIds($gameId, $ids));
        } catch (QueryException $e) {
            Log::error('Scoring alert receipt transaction failed', ['game_id' => $gameId, 'user_id' => $userId, 'sql' => $e->getSql(), 'bindings' => $e->getBindings(), 'error' => $e->getMessage()]);
            throw $e;
        } catch (Throwable $e) {
            Log::error('Scoring alert receipt transaction failed', ['game_id' => $gameId, 'user_id' => $userId, 'error' => $e->getMessage()]);
            throw $e;
        }

        $delivered = true;
        if ($receivedIds !== []) {
            try {
                event(new ScoringAlertsChanged($gameId, null, [], $receivedIds));
            } catch (Throwable $e) {
                Log::warning('Scoring alert receipt broadcast failed', ['game_id' => $gameId, 'alert_ids' => $receivedIds, 'error' => $e->getMessage()]);
                $delivered = false;
            }
        }

        return ['received_ids' => $receivedIds, 'broadcast_delivered' => $delivered];
    }

    /**
     * Acknowledge a set of observed alerts.
     *
     * @param int $gameId Game identifier.
     * @param int $userId Host identifier.
     * @param array<int, int> $ids Observed alert IDs.
     * @return bool Whether the live acknowledgment was broadcast.
     * Logic: only the current host may remove the specified alerts; report broadcast failure separately.
     */
    public function acknowledge(int $gameId, int $userId, array $ids): bool
    {
        if (! $this->games->isGameCreator($gameId, $userId)) {
            throw new AuthorizationException();
        }
        $this->alerts->deleteIds($gameId, $ids);
        try {
            event(new ScoringAlertsChanged($gameId, null, $ids));
            return true;
        } catch (Throwable $e) {
            Log::warning('Scoring alert acknowledgment broadcast failed', ['game_id' => $gameId, 'alert_ids' => $ids, 'error' => $e->getMessage()]);
            return false;
        }
    }
}
