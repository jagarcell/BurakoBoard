<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Create the outstanding scoring alerts table.
     *
     * @return void
     * Logic: index alerts by game and round and cascade deletions with their game and team.
     */
    public function up(): void
    {
        Schema::create('scoring_alerts', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('game_id')->constrained()->cascadeOnDelete();
            $table->foreignId('team_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('round_number');
            $table->string('input_key', 64);
            $table->timestamps();
            $table->index(['game_id', 'round_number']);
            $table->index('team_id');
        });
    }

    /**
     * Remove the outstanding scoring alerts table.
     *
     * @return void
     * Logic: drop the table created by this migration.
     */
    public function down(): void
    {
        Schema::dropIfExists('scoring_alerts');
    }
};
