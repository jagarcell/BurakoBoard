<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;

class AcknowledgeScoringAlertsRequest extends FormRequest
{
    /**
     * Permit the request to reach the service authorization.
     *
     * @return bool
     * Logic: the service checks whether the user is the host.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Validate the acknowledged alert IDs.
     *
     * @return array<string, mixed>
     * Logic: only explicitly observed alert IDs may be removed.
     */
    public function rules(): array
    {
        return [
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['required', 'integer', 'min:1', 'distinct'],
        ];
    }
}
