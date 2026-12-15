<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ScoringAlert extends Model
{
    protected $table = 'scoring_alerts';

    protected $primaryKey = 'id';

    protected $fillable = ['game_id', 'team_id', 'round_number', 'input_key', 'viewer_id', 'received_at'];

    protected $casts = [
        'game_id' => 'integer',
        'team_id' => 'integer',
        'round_number' => 'integer',
        'viewer_id' => 'integer',
        'received_at' => 'datetime',
    ];
}
