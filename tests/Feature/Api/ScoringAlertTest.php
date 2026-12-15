<?php

namespace Tests\Feature\Api;

use App\Enums\GameUserRole;
use App\Events\ScoringAlertsChanged;
use App\Models\BaseElement;
use App\Models\Game;
use App\Models\Team;
use App\Models\User;
use App\Repositories\GameRepository;
use App\Repositories\TeamRepository;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Tests\TestCase;

class ScoringAlertTest extends TestCase
{
    use RefreshDatabase;

    /**
     * Verify alert creation, authorization, persistence, acknowledgment, and the round guard.
     *
     * @return void
     * Logic: exercise a viewer and host using a real game and persisted alert.
     */
    public function test_viewer_alert_survives_reload_and_blocks_round_until_host_acknowledges(): void
    {
        Event::fake([ScoringAlertsChanged::class]);
        $games = app(GameRepository::class);
        $teams = app(TeamRepository::class);
        $host = User::factory()->create();
        $viewer = User::factory()->create();
        $game = $games->createGame(['name' => 'Alerts', 'target_points' => 2000, 'status' => 'in_progress', 'current_round_number' => 0]);
        $games->attachUserToGame($game->id, $host->id, GameUserRole::Creator->value);
        $games->attachUserToGame($game->id, $viewer->id, GameUserRole::Viewer->value);
        $teamA = $teams->createTeam(['name' => 'Alpha']);
        $teamB = $teams->createTeam(['name' => 'Beta']);
        $teams->attachTeamToGame($game->id, $teamA->id);
        $teams->attachTeamToGame($game->id, $teamB->id);
        $element = BaseElement::query()->create(['name' => 'test', 'label' => 'Test', 'points' => 10, 'penalty' => 0, 'input_type' => 'boolean']);
        $payload = ['team_id' => $teamA->id, 'round_number' => 1, 'input_key' => (string) $element->id];

        $response = $this->actingAs($viewer)->postJson("/api/v1/games/{$game->id}/scoring-alerts", $payload)->assertCreated();
        $id = $response->json('data.alert.id');
        $secondId = $this->actingAs($viewer)->postJson("/api/v1/games/{$game->id}/scoring-alerts", $payload)->assertCreated()->json('data.alert.id');
        $this->actingAs($host)->getJson("/api/v1/games/{$game->id}/scoring-alerts")->assertOk()->assertJsonPath('data.alerts.0.id', $id);
        $this->actingAs($viewer)->postJson("/api/v1/games/{$game->id}/scoring-alerts/acknowledge", ['ids' => [$id]])->assertForbidden();
        $this->actingAs($host)->postJson("/api/v1/games/{$game->id}/rounds", ['scores' => [
            ['team_id' => $teamA->id, 'points' => 10],
            ['team_id' => $teamB->id, 'points' => 0],
        ]])->assertUnprocessable();
        $this->assertDatabaseHas('scoring_alerts', ['id' => $id]);
        $this->actingAs($host)->postJson("/api/v1/games/{$game->id}/scoring-alerts/acknowledge", ['ids' => [$id]])->assertOk();
        $this->assertDatabaseMissing('scoring_alerts', ['id' => $id]);
        $this->assertDatabaseHas('scoring_alerts', ['id' => $secondId]);
        $this->actingAs($host)->postJson("/api/v1/games/{$game->id}/rounds", ['scores' => [
            ['team_id' => $teamA->id, 'points' => 10],
            ['team_id' => $teamB->id, 'points' => 0],
        ]])->assertUnprocessable();
        $this->actingAs($host)->postJson("/api/v1/games/{$game->id}/scoring-alerts/acknowledge", ['ids' => [$secondId]])->assertOk();
        $this->actingAs($host)->postJson("/api/v1/games/{$game->id}/rounds", ['scores' => [
            ['team_id' => $teamA->id, 'points' => 10],
            ['team_id' => $teamB->id, 'points' => 0],
        ]])->assertSuccessful();
        $this->actingAs($viewer)->postJson("/api/v1/games/{$game->id}/scoring-alerts", $payload)->assertUnprocessable();
        Event::assertDispatched(ScoringAlertsChanged::class);
    }

    /**
     * Reject unauthenticated users and users without a viewer membership.
     *
     * @return void
     * Logic: validate access at the endpoint and membership service boundaries.
     */
    public function test_nonmembers_and_hosts_cannot_create_alerts(): void
    {
        $games = app(GameRepository::class);
        $host = User::factory()->create();
        $stranger = User::factory()->create();
        $game = $games->createGame(['name' => 'Alerts', 'target_points' => 2000, 'status' => 'in_progress', 'current_round_number' => 0]);
        $games->attachUserToGame($game->id, $host->id, GameUserRole::Creator->value);
        $payload = ['team_id' => 1, 'round_number' => 1, 'input_key' => 'cardsInHand'];

        $this->postJson("/api/v1/games/{$game->id}/scoring-alerts", $payload)->assertUnauthorized();
        $this->actingAs($host)->postJson("/api/v1/games/{$game->id}/scoring-alerts", $payload)->assertForbidden();
        $this->actingAs($stranger)->postJson("/api/v1/games/{$game->id}/scoring-alerts", $payload)->assertNotFound();
    }

    /**
     * Verify host receipts and viewer attribution persist independently per alert.
     *
     * @return void
     * Logic: create alerts from two viewers and confirm only the host can report receipt.
     */
    public function test_host_receipt_and_viewer_attribution_survive_reload(): void
    {
        Event::fake([ScoringAlertsChanged::class]);
        $games = app(GameRepository::class);
        $teams = app(TeamRepository::class);
        $host = User::factory()->create();
        $viewer = User::factory()->create();
        $otherViewer = User::factory()->create();
        $game = $games->createGame(['name' => 'Alerts', 'target_points' => 2000, 'status' => 'in_progress', 'current_round_number' => 0]);
        $otherGame = $games->createGame(['name' => 'Other alerts', 'target_points' => 2000, 'status' => 'in_progress', 'current_round_number' => 0]);
        $games->attachUserToGame($game->id, $host->id, GameUserRole::Creator->value);
        $games->attachUserToGame($otherGame->id, $host->id, GameUserRole::Creator->value);
        $games->attachUserToGame($game->id, $viewer->id, GameUserRole::Viewer->value);
        $games->attachUserToGame($game->id, $otherViewer->id, GameUserRole::Viewer->value);
        $team = $teams->createTeam(['name' => 'Alpha']);
        $teams->attachTeamToGame($game->id, $team->id);
        $payload = ['team_id' => $team->id, 'round_number' => 1, 'input_key' => 'cardsInHand'];

        $id = $this->actingAs($viewer)->postJson("/api/v1/games/{$game->id}/scoring-alerts", $payload)
            ->assertCreated()->assertJsonPath('data.alert.viewer_id', $viewer->id)
            ->assertJsonPath('data.alert.received', false)->json('data.alert.id');
        $otherId = $this->actingAs($otherViewer)->postJson("/api/v1/games/{$game->id}/scoring-alerts", $payload)
            ->assertCreated()->json('data.alert.id');

        $this->actingAs($viewer)->postJson("/api/v1/games/{$game->id}/scoring-alerts/receive", ['ids' => [$id]])->assertForbidden();
        $this->actingAs($host)->postJson("/api/v1/games/{$otherGame->id}/scoring-alerts/receive", ['ids' => [$id]])
            ->assertOk()->assertJsonPath('data.received_ids', []);
        $this->assertDatabaseHas('scoring_alerts', ['id' => $id, 'received_at' => null]);
        $this->actingAs($host)->postJson("/api/v1/games/{$game->id}/scoring-alerts/receive", ['ids' => [$id]])
            ->assertOk()->assertJsonPath('data.received_ids', [$id]);
        $this->actingAs($viewer)->getJson("/api/v1/games/{$game->id}/scoring-alerts")
            ->assertOk()->assertJsonPath('data.alerts.0.received', true)
            ->assertJsonPath('data.alerts.1.viewer_id', $otherViewer->id)
            ->assertJsonPath('data.alerts.1.received', false);
        Event::assertDispatched(ScoringAlertsChanged::class, fn ($event) =>
            $event->receivedIds === [$id] && $event->broadcastWith()['received_ids'] === [$id]
        );
        Event::assertDispatched(ScoringAlertsChanged::class, fn ($event) =>
            $event->alert?->id === $id
            && $event->broadcastWith()['alert']['viewer_id'] === $viewer->id
            && $event->broadcastWith()['alert']['received'] === false
        );

        $this->actingAs($host)->postJson("/api/v1/games/{$game->id}/scoring-alerts/acknowledge", ['ids' => [$id]])->assertOk();
        $this->actingAs($host)->postJson("/api/v1/games/{$game->id}/scoring-alerts/receive", ['ids' => [$id, $otherId]])
            ->assertOk()->assertJsonPath('data.received_ids', [$otherId]);
        $this->assertDatabaseMissing('scoring_alerts', ['id' => $id]);
    }
}
