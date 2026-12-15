<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ScoringAlertResource extends JsonResource
{
    /**
     * Represent an alert for the scoring interface.
     *
     * @param \Illuminate\Http\Request $request Current request.
     * @return array<string, mixed> Alert identity.
     * Logic: expose only the identifiers needed to locate and acknowledge the input.
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'team_id' => $this->team_id,
            'round_number' => $this->round_number,
            'input_key' => $this->input_key,
            'viewer_id' => $this->viewer_id,
            'received' => $this->received_at !== null,
        ];
    }
}
