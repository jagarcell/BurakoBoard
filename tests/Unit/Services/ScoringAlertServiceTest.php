<?php

namespace Tests\Unit\Services;

use App\Enums\GameStatus;
use App\Events\ScoringAlertsChanged;
use App\Models\Game;
use App\Models\ScoringAlert;
use App\Repositories\GameRepository;
use App\Repositories\ScoringAlertRepository;
use App\Repositories\TeamRepository;
use App\Services\ScoringAlertService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Mockery;
use Tests\TestCase;

class ScoringAlertServiceTest extends TestCase
{
    /**
     * Verify a viewer can persist and broadcast an alert.
     *
     * @return void
     * Logic: mock all repositories and execute the transaction callback in isolation.
     */
    public function test_viewer_creates_an_alert_for_the_active_round(): void
    {
        Event::fake([ScoringAlertsChanged::class]);
        $games = Mockery::mock(GameRepository::class);
        $teams = Mockery::mock(TeamRepository::class);
        $alerts = Mockery::mock(ScoringAlertRepository::class);
        $membership = new Game();
        $membership->user_role = 'viewer';
        $game = new Game(['status' => GameStatus::InProgress, 'current_round_number' => 2]);
        $data = ['team_id' => 3, 'round_number' => 3, 'input_key' => 'cardsInHand'];
        $alert = new ScoringAlert(['game_id' => 1, ...$data]);
        $alert->id = 4;
        $games->shouldReceive('getGameWithUserRole')->once()->with(1, 2)->andReturn($membership);
        $teams->shouldReceive('findTeamInGameOrFail')->once()->with(1, 3)->andReturn(new \App\Models\Team());
        $games->shouldReceive('lockGameOrFail')->once()->with(1)->andReturn($game);
        $alerts->shouldReceive('create')->once()->with(Mockery::on(fn ($attributes) => $attributes['viewer_id'] === 2))->andReturn($alert);
        DB::shouldReceive('transaction')->once()->andReturnUsing(fn ($callback) => $callback());

        $result = (new ScoringAlertService($games, $teams, $alerts))->create(1, 2, $data);
        $this->assertSame($alert, $result['alert']);
        $this->assertTrue($result['broadcast_delivered']);
        Event::assertDispatched(ScoringAlertsChanged::class);
    }

    /**
     * Confirm receipt of alerts observed by the host.
     *
     * @return void
     * Logic: mock repository and transaction behavior and broadcast the persisted identifiers.
     */
    public function test_host_confirms_receipt_of_outstanding_alerts(): void
    {
        Event::fake([ScoringAlertsChanged::class]);
        $games = Mockery::mock(GameRepository::class);
        $alerts = Mockery::mock(ScoringAlertRepository::class);
        $games->shouldReceive('isGameCreator')->once()->with(1, 2)->andReturn(true);
        $alerts->shouldReceive('receiveIds')->once()->with(1, [4, 5])->andReturn([4]);
        DB::shouldReceive('transaction')->once()->andReturnUsing(fn ($callback) => $callback());

        $service = new ScoringAlertService($games, Mockery::mock(TeamRepository::class), $alerts);
        $this->assertSame(['received_ids' => [4], 'broadcast_delivered' => true], $service->receive(1, 2, [4, 5]));
        Event::assertDispatched(ScoringAlertsChanged::class, fn ($event) => $event->receivedIds === [4]);
    }

    /**
     * Reject a receipt submitted by a non-host.
     *
     * @return void
     * Logic: enforce host authorization before touching alert persistence.
     */
    public function test_nonhost_cannot_confirm_receipt(): void
    {
        $games = Mockery::mock(GameRepository::class);
        $games->shouldReceive('isGameCreator')->once()->with(1, 2)->andReturn(false);
        $service = new ScoringAlertService($games, Mockery::mock(TeamRepository::class), Mockery::mock(ScoringAlertRepository::class));
        $this->expectException(AuthorizationException::class);
        $service->receive(1, 2, [4]);
    }

    /**
     * Ignore alert identifiers that are no longer outstanding.
     *
     * @return void
     * Logic: return an empty receipt without broadcasting a nonexistent alert.
     */
    public function test_missing_alerts_are_not_broadcast_as_received(): void
    {
        Event::fake([ScoringAlertsChanged::class]);
        $games = Mockery::mock(GameRepository::class);
        $alerts = Mockery::mock(ScoringAlertRepository::class);
        $games->shouldReceive('isGameCreator')->once()->with(1, 2)->andReturn(true);
        $alerts->shouldReceive('receiveIds')->once()->with(1, [4])->andReturn([]);
        DB::shouldReceive('transaction')->once()->andReturnUsing(fn ($callback) => $callback());
        $service = new ScoringAlertService($games, Mockery::mock(TeamRepository::class), $alerts);
        $this->assertSame(['received_ids' => [], 'broadcast_delivered' => true], $service->receive(1, 2, [4]));
        Event::assertNotDispatched(ScoringAlertsChanged::class);
    }

    /**
     * Log and propagate an unexpected receipt transaction failure.
     *
     * @return void
     * Logic: do not report a receipt when persistence fails.
     */
    public function test_receipt_transaction_failure_is_logged_and_rethrown(): void
    {
        $games = Mockery::mock(GameRepository::class);
        $games->shouldReceive('isGameCreator')->once()->with(1, 2)->andReturn(true);
        DB::shouldReceive('transaction')->once()->andThrow(new \RuntimeException('database unavailable'));
        Log::shouldReceive('error')->once()->with('Scoring alert receipt transaction failed', Mockery::on(
            fn ($context) => $context['game_id'] === 1 && $context['user_id'] === 2 && $context['error'] === 'database unavailable'
        ));
        $service = new ScoringAlertService($games, Mockery::mock(TeamRepository::class), Mockery::mock(ScoringAlertRepository::class));
        $this->expectException(\RuntimeException::class);
        $service->receive(1, 2, [4]);
    }

    /**
     * Report a receipt broadcast failure after saving the receipt.
     *
     * @return void
     * Logic: retain the persisted result and log the external broadcast failure.
     */
    public function test_receipt_reports_broadcast_failure(): void
    {
        $games = Mockery::mock(GameRepository::class);
        $alerts = Mockery::mock(ScoringAlertRepository::class);
        $games->shouldReceive('isGameCreator')->once()->with(1, 2)->andReturn(true);
        $alerts->shouldReceive('receiveIds')->once()->with(1, [4])->andReturn([4]);
        DB::shouldReceive('transaction')->once()->andReturnUsing(fn ($callback) => $callback());
        Event::shouldReceive('dispatch')->once()->andThrow(new \RuntimeException('broadcast offline'));
        Log::shouldReceive('warning')->once();
        $service = new ScoringAlertService($games, Mockery::mock(TeamRepository::class), $alerts);
        $this->assertSame(['received_ids' => [4], 'broadcast_delivered' => false], $service->receive(1, 2, [4]));
    }

    /**
     * Ensure only the host can acknowledge alerts.
     *
     * @return void
     * Logic: reject the request before touching the alert repository.
     */
    public function test_nonhost_cannot_acknowledge(): void
    {
        $games = Mockery::mock(GameRepository::class);
        $games->shouldReceive('isGameCreator')->once()->with(1, 2)->andReturn(false);
        $service = new ScoringAlertService($games, Mockery::mock(TeamRepository::class), Mockery::mock(ScoringAlertRepository::class));
        $this->expectException(AuthorizationException::class);
        $service->acknowledge(1, 2, [4]);
    }

    /**
     * Report a broadcast failure after acknowledgment has been persisted.
     *
     * @return void
     * Logic: log the external failure and return a non-success delivery indicator.
     */
    public function test_acknowledgment_reports_broadcast_failure(): void
    {
        $games = Mockery::mock(GameRepository::class);
        $alerts = Mockery::mock(ScoringAlertRepository::class);
        $games->shouldReceive('isGameCreator')->once()->with(1, 2)->andReturn(true);
        $alerts->shouldReceive('deleteIds')->once()->with(1, [4]);
        Event::shouldReceive('dispatch')->once()->andThrow(new \RuntimeException('broadcast offline'));
        Log::shouldReceive('warning')->once();
        $service = new ScoringAlertService($games, Mockery::mock(TeamRepository::class), $alerts);
        $this->assertFalse($service->acknowledge(1, 2, [4]));
    }

    /**
     * Reject stale round alerts.
     *
     * @return void
     * Logic: compare the request round to the locked game before persisting.
     */
    public function test_stale_round_is_rejected(): void
    {
        $games = Mockery::mock(GameRepository::class);
        $teams = Mockery::mock(TeamRepository::class);
        $alerts = Mockery::mock(ScoringAlertRepository::class);
        $membership = new Game();
        $membership->user_role = 'viewer';
        $games->shouldReceive('getGameWithUserRole')->once()->andReturn($membership);
        $teams->shouldReceive('findTeamInGameOrFail')->once()->andReturn(new \App\Models\Team());
        $games->shouldReceive('lockGameOrFail')->once()->andReturn(new Game(['status' => GameStatus::InProgress, 'current_round_number' => 3]));
        DB::shouldReceive('transaction')->once()->andReturnUsing(fn ($callback) => $callback());
        $this->expectException(ValidationException::class);
        (new ScoringAlertService($games, $teams, $alerts))->create(1, 2, ['team_id' => 3, 'round_number' => 3, 'input_key' => 'cardsInHand']);
    }
}
