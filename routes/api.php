<?php

use App\Http\Controllers\Api\V1\BaseElementController;
use App\Http\Controllers\Api\V1\CardWeightController;
use App\Http\Controllers\Api\V1\GameController;
use App\Http\Controllers\Api\V1\RoundController;
use App\Http\Controllers\Api\V1\RoundDraftController;
use App\Http\Controllers\Api\V1\ScoringAlertController;
use App\Http\Controllers\Api\V1\TeamController;
use App\Http\Controllers\Api\V1\TeamPlayerController;
use App\Http\Controllers\Api\V1\UserController;
use App\Http\Controllers\Api\V1\UserVoiceAliasController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::get('/health', fn () => [
        'app' => config('app.name'),
        'health' => 'ok',
    ]);

    Route::get('/base-elements', [BaseElementController::class, 'index']);
    Route::get('/card-weights', [CardWeightController::class, 'index']);

    Route::get('/games/{gameId}', [GameController::class, 'show']);
    Route::get('/games/{gameId}/rounds', [GameController::class, 'rounds']);
    Route::get('/games/{gameId}/has-two-teams', [GameController::class, 'hasTwoTeams']);
    Route::get('/games/{gameId}/rematch-chain', [GameController::class, 'rematchChain']);
    Route::get('/games/{gameId}/round-draft', [RoundDraftController::class, 'show']);
    Route::get('/games/{gameId}/rounds/{roundNumber}/draft', [RoundDraftController::class, 'showByRound']);

    Route::middleware(['auth:sanctum', 'throttle:api'])->group(function () {
        Route::get('/users', [UserController::class, 'index']);
        Route::get('/teams', [TeamController::class, 'index']);

        Route::get('/games', [GameController::class, 'index']);
        Route::post('/games', [GameController::class, 'store']);
        Route::put('/games/{gameId}', [GameController::class, 'update']);
        Route::delete('/games/{gameId}', [GameController::class, 'destroy']);
        Route::post('/games/{gameId}/rematch', [GameController::class, 'rematch']);
        Route::patch('/games/{gameId}/extend', [GameController::class, 'extend']);

        Route::put('/games/{gameId}/shuffler', [GameController::class, 'setInitialShuffler']);
        Route::put('/games/{gameId}/shuffler/random', [GameController::class, 'setRandomInitialShuffler']);

        Route::post('/games/{gameId}/teams', [TeamController::class, 'store']);
        Route::post('/games/{gameId}/teams/random', [TeamController::class, 'storeRandom']);
        Route::put('/games/{gameId}/teams/{teamId}', [TeamController::class, 'update']);
        Route::put('/games/{gameId}/teams/{teamId}/batch', [TeamController::class, 'batchUpdate']);
        Route::post('/games/{gameId}/teams/{teamId}/attach', [TeamController::class, 'attach']);

        Route::post('/games/{gameId}/teams/{teamId}/players', [TeamPlayerController::class, 'store']);
        Route::delete('/games/{gameId}/teams/{teamId}/players/{playerId}', [TeamPlayerController::class, 'destroy']);
        Route::put('/games/{gameId}/players/swap-seats', [TeamPlayerController::class, 'swapSeats']);

        Route::post('/games/{gameId}/rounds', [RoundController::class, 'store']);
        Route::patch('/games/{gameId}/rounds/{roundNumber}', [RoundController::class, 'amend']);
        Route::put('/games/{gameId}/round-draft', [RoundDraftController::class, 'upsert']);
        Route::delete('/games/{gameId}/round-draft', [RoundDraftController::class, 'destroy']);
        Route::get('/games/{gameId}/scoring-alerts', [ScoringAlertController::class, 'index']);
        Route::post('/games/{gameId}/scoring-alerts', [ScoringAlertController::class, 'store']);
        Route::post('/games/{gameId}/scoring-alerts/receive', [ScoringAlertController::class, 'receive']);
        Route::post('/games/{gameId}/scoring-alerts/acknowledge', [ScoringAlertController::class, 'acknowledge']);

        Route::get('/invitations', [GameController::class, 'pendingInvitations']);
        Route::get('/games/{gameId}/invitable-users', [UserController::class, 'indexInvitable']);
        Route::post('/games/{gameId}/invitations', [GameController::class, 'storeInvitations']);
        Route::put('/games/{gameId}/invitation', [GameController::class, 'acceptInvitation']);
        Route::get('/games/{gameId}/viewers', [GameController::class, 'listViewers']);
        Route::put('/games/{gameId}/host', [GameController::class, 'delegateHost']);

        Route::get('/user', function (Request $request) {
            return [
                'user' => $request->user(),
            ];
        });

        Route::get('/user/voice-aliases', [UserVoiceAliasController::class, 'index']);
        Route::post('/user/voice-aliases', [UserVoiceAliasController::class, 'store']);
        Route::delete('/user/voice-aliases/{aliasId}', [UserVoiceAliasController::class, 'destroy']);
    });
});
