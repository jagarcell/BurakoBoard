<?php

namespace App\Repositories;

use App\Models\BaseElement;
use App\Models\ScoringAlert;
use Illuminate\Support\Collection;

class ScoringAlertRepository
{
    /**
     * Get outstanding alerts for a game.
     *
     * @param int $gameId Game identifier.
     * @return \Illuminate\Support\Collection Outstanding alerts.
     * Logic: retrieve only fields needed by the alert interface.
     */
    public function forGame(int $gameId): Collection
    {
        return ScoringAlert::query()->where('game_id', $gameId)
            ->orderBy('id')->get(['id', 'game_id', 'team_id', 'round_number', 'input_key', 'viewer_id', 'received_at']);
    }

    /**
     * Determine whether a game has outstanding alerts.
     *
     * @param int $gameId Game identifier.
     * @return bool Whether any alert is outstanding.
     * Logic: use an existence query so round recording cannot bypass pending alerts.
     */
    public function hasOutstanding(int $gameId): bool
    {
        return ScoringAlert::query()->where('game_id', $gameId)->exists();
    }

    /**
     * Check that an element exists in the scoring catalogue.
     *
     * @param int $elementId Element identifier.
     * @return bool Whether the element exists.
     * Logic: validate the catalogue identifier without hydrating a model.
     */
    public function elementExists(int $elementId): bool
    {
        return BaseElement::query()->whereKey($elementId)->exists();
    }

    /**
     * Create an outstanding alert.
     *
     * @param array<string, mixed> $attributes Validated alert attributes.
     * @return \App\Models\ScoringAlert The saved alert.
     * Logic: persist an independent alert so a concurrent acknowledgment cannot remove a newer request.
     */
    public function create(array $attributes): ScoringAlert
    {
        return ScoringAlert::query()->create($attributes);
    }

    /**
     * Mark outstanding alerts as received by the host.
     *
     * @param int $gameId Game identifier.
     * @param array<int, int> $ids Observed alert identifiers.
     * @return array<int, int> Received alert identifiers still outstanding.
     * Logic: lock matching rows and mark any not already received.
     */
    public function receiveIds(int $gameId, array $ids): array
    {
        $receivedIds = ScoringAlert::query()->where('game_id', $gameId)->whereIn('id', $ids)
            ->lockForUpdate()->pluck('id')->all();

        if ($receivedIds !== []) {
            ScoringAlert::query()->where('game_id', $gameId)->whereIn('id', $receivedIds)
                ->whereNull('received_at')->update(['received_at' => now()]);
        }

        return $receivedIds;
    }

    /**
     * Delete acknowledged alerts belonging to a game.
     *
     * @param int $gameId Game identifier.
     * @param array<int, int> $ids Alert identifiers observed by the host.
     * @return void
     * Logic: restrict deletion to the game and the exact IDs acknowledged.
     */
    public function deleteIds(int $gameId, array $ids): void
    {
        ScoringAlert::query()->where('game_id', $gameId)->whereIn('id', $ids)->delete();
    }
}
