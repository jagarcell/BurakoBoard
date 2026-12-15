<?php

namespace App\Events;

use App\Models\ScoringAlert;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;

class ScoringAlertsChanged implements ShouldBroadcastNow
{
    use Dispatchable;

    /**
     * Construct an alert notification.
     *
     * @param int $gameId Game identifier.
     * @param \App\Models\ScoringAlert|null $alert Created alert, if any.
     * @param array<int, int> $removedIds Acknowledged identifiers.
     * @param array<int, int> $receivedIds Identifiers received by the host.
     * @return void
     * Logic: carry incremental changes on the authenticated game channel.
     */
    public function __construct(public int $gameId, public ?ScoringAlert $alert, public array $removedIds, public array $receivedIds = []) {}

    /**
     * Select the private game channel.
     *
     * @return array<int, \Illuminate\Broadcasting\PrivateChannel>
     * Logic: restrict delivery to authenticated game members.
     */
    public function broadcastOn(): array
    {
        return [new PrivateChannel('game.'.$this->gameId)];
    }

    /**
     * Name the broadcast event.
     *
     * @return string
     * Logic: provide the Echo listener with a stable event name.
     */
    public function broadcastAs(): string
    {
        return 'scoring.alerts.changed';
    }

    /**
     * Serialize the incremental change.
     *
     * @return array<string, mixed>
     * Logic: publish the alert or exact IDs received or removed by acknowledgment.
     */
    public function broadcastWith(): array
    {
        return [
            'alert' => $this->alert === null ? null : [
                'id' => $this->alert->id,
                'team_id' => $this->alert->team_id,
                'round_number' => $this->alert->round_number,
                'input_key' => $this->alert->input_key,
                'viewer_id' => $this->alert->viewer_id,
                'received' => $this->alert->received_at !== null,
            ],
            'removed_ids' => $this->removedIds,
            'received_ids' => $this->receivedIds,
        ];
    }
}
