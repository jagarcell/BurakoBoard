<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

class StoreScoringAlertRequest extends FormRequest
{
    /**
     * Permit the request to reach the service authorization.
     *
     * @return bool
     * Logic: the service checks the authenticated user's game role.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Validate the input identity.
     *
     * @return array<string, mixed>
     * Logic: accept card fields or element IDs including a second slot.
     */
    public function rules(): array
    {
        return [
            'team_id' => ['required', 'integer', 'min:1'],
            'round_number' => ['required', 'integer', 'min:1'],
            'input_key' => ['required', 'string', 'regex:/^(?:cardsInHand|cardsOnTable|[1-9][0-9]*(?::2)?)$/'],
        ];
    }
}
