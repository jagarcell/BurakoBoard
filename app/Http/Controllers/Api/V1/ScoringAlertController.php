<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\AcknowledgeScoringAlertsRequest;
use App\Http\Requests\Api\V1\StoreScoringAlertRequest;
use App\Http\Resources\Api\V1\ScoringAlertResource;
use App\Services\ScoringAlertService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ScoringAlertController extends Controller
{
    /**
     * Construct the alert controller.
     *
     * @param \App\Services\ScoringAlertService $service Alert service.
     * @return void
     * Logic: delegate alert operations to the service.
     */
    public function __construct(private readonly ScoringAlertService $service) {}

    /**
     * List outstanding alerts.
     *
     * @param \Illuminate\Http\Request $request Authenticated request.
     * @param int $gameId Game identifier.
     * @return \Illuminate\Http\JsonResponse Named alert collection.
     * Logic: authorize through the service and serialize the result.
     */
    public function index(Request $request, int $gameId): JsonResponse
    {
        return response()->json(['alerts' => ScoringAlertResource::collection($this->service->list($gameId, (int) $request->user()->id))]);
    }

    /**
     * Create a scoring alert.
     *
     * @param \App\Http\Requests\Api\V1\StoreScoringAlertRequest $request Validated request.
     * @param int $gameId Game identifier.
     * @return \Illuminate\Http\JsonResponse Named alert.
     * Logic: delegate viewer authorization and persistence and include the broadcast outcome.
     */
    public function store(StoreScoringAlertRequest $request, int $gameId): JsonResponse
    {
        $result = $this->service->create($gameId, (int) $request->user()->id, $request->validated());

        return response()->json([
            'alert' => new ScoringAlertResource($result['alert']),
            'broadcast_delivered' => $result['broadcast_delivered'],
        ], 201);
    }

    /**
     * Acknowledge scoring alerts.
     *
     * @param \App\Http\Requests\Api\V1\AcknowledgeScoringAlertsRequest $request Validated request.
     * @param int $gameId Game identifier.
     * @return \Illuminate\Http\JsonResponse Acknowledged IDs.
     * Logic: delegate host authorization, delete only observed IDs and report the broadcast outcome.
     */
    public function acknowledge(AcknowledgeScoringAlertsRequest $request, int $gameId): JsonResponse
    {
        $ids = $request->validated()['ids'];
        $delivered = $this->service->acknowledge($gameId, (int) $request->user()->id, $ids);

        return response()->json(['acknowledged_ids' => $ids, 'broadcast_delivered' => $delivered]);
    }
}
