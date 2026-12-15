<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Add the viewer and host receipt to outstanding alerts.
     *
     * @return void
     *              Logic: leave existing alerts unattributed and index viewer-scoped lookups.
     */
    public function up(): void
    {
        Schema::table('scoring_alerts', function (Blueprint $table): void {
            $table->foreignId('viewer_id')->nullable()->index()->constrained('users')->nullOnDelete();
            $table->timestamp('received_at')->nullable();
            $table->index(['game_id', 'viewer_id']);
            $table->index(['game_id', 'received_at']);
        });
    }

    /**
     * Remove alert receipt tracking.
     *
     * @return void
     *              Logic: remove the viewer index, foreign key, and receipt columns.
     */
    public function down(): void
    {
        Schema::table('scoring_alerts', function (Blueprint $table): void {
            $table->dropIndex(['game_id', 'viewer_id']);
            $table->dropIndex(['game_id', 'received_at']);
            $table->dropConstrainedForeignId('viewer_id');
            $table->dropColumn('received_at');
        });
    }
};
