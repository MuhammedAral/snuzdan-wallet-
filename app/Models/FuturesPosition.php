<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * FuturesPosition — Kaldıraçlı/Vadeli İşlem Pozisyonu
 */
class FuturesPosition extends Model
{
    use HasUuids;

    protected $fillable = [
        'workspace_id',
        'created_by_user_id',
        'asset_id',
        'direction',
        'leverage',
        'entry_price',
        'size',
        'margin',
        'liquidation_price',
        'realized_pnl',
        'status',
        'closed_at',
    ];

    protected $casts = [
        'leverage' => 'integer',
        'entry_price' => 'float',
        'size' => 'float',
        'margin' => 'float',
        'liquidation_price' => 'float',
        'realized_pnl' => 'float',
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
        'closed_at' => 'datetime',
    ];

    /**
     * Varlık ilişkisi (BTC, ETH vb.)
     */
    public function asset(): BelongsTo
    {
        return $this->belongsTo(Asset::class);
    }

    /**
     * Pozisyonu açan kullanıcı
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_user_id');
    }
}
