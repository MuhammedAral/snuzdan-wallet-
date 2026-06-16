<?php

namespace App\Services;

use App\Models\FuturesPosition;
use App\Models\Asset;
use App\Services\PriceService;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class FuturesService
{
    private PriceService $priceService;

    public function __construct(PriceService $priceService)
    {
        $this->priceService = $priceService;
    }

    /**
     * Canlı fiyatı API'den çekmeye zorlar, başarısız olursa son bilinen fiyatı alır.
     */
    private function getFreshPrice(Asset $asset): float
    {
        try {
            return $this->priceService->fetchAndCache($asset);
        } catch (\Exception $e) {
            try {
                return $this->priceService->getLatestPrice($asset);
            } catch (\Exception $e2) {
                throw new RuntimeException("Fiyat alınamadı: " . $asset->symbol);
            }
        }
    }

    /**
     * Likidasyon fiyatını hesapla.
     */
    public function calculateLiquidationPrice(float $entryPrice, int $leverage, string $direction): float
    {
        if ($leverage <= 0) {
            throw new RuntimeException("Kaldıraç 0 veya daha küçük olamaz.");
        }

        if (strtoupper($direction) === 'LONG') {
            return $entryPrice * (1 - (1 / $leverage));
        } else {
            return $entryPrice * (1 + (1 / $leverage));
        }
    }

    /**
     * Canlı Kâr/Zarar ve likidasyon durumunu hesapla.
     */
    public function calculatePnL(FuturesPosition $position, float $currentPrice): array
    {
        $entryPrice = $position->entry_price;
        $size = $position->size;
        $margin = $position->margin;
        $leverage = $position->leverage;
        $direction = strtoupper($position->direction);
        $liqPrice = $position->liquidation_price;

        $pnlAmount = 0.0;
        $isLiquidated = false;

        if ($direction === 'LONG') {
            $pnlAmount = ($currentPrice - $entryPrice) * $size;
            if ($currentPrice <= $liqPrice) {
                $isLiquidated = true;
            }
        } else { // SHORT
            $pnlAmount = ($entryPrice - $currentPrice) * $size;
            if ($currentPrice >= $liqPrice) {
                $isLiquidated = true;
            }
        }

        // PnL yüzdesi (teminattaki değişimi yansıtır)
        $pnlPercentage = ($pnlAmount / $margin) * 100;

        if ($isLiquidated) {
            $pnlAmount = -$margin; // Likidasyonda tüm teminat gider
            $pnlPercentage = -100.0;
        }

        return [
            'current_price' => $currentPrice,
            'pnl_amount' => round($pnlAmount, 4),
            'pnl_percentage' => round($pnlPercentage, 2),
            'is_liquidated' => $isLiquidated
        ];
    }

    /**
     * Yeni kaldıraçlı pozisyon aç.
     */
    public function openPosition(array $data): FuturesPosition
    {
        return DB::transaction(function () use ($data) {
            $asset = Asset::findOrFail($data['asset_id']);
            $direction = strtoupper($data['direction']);
            $leverage = (int) $data['leverage'];
            $margin = (float) $data['margin'];

            // Canlı giriş fiyatını çek
            $entryPrice = $this->getFreshPrice($asset);

            // Likidasyon fiyatını otomatik hesapla
            $liqPrice = $this->calculateLiquidationPrice($entryPrice, $leverage, $direction);

            // Pozisyon büyüklüğünü hesapla: Büyüklük = (Teminat * Kaldıraç) / Giriş Fiyatı
            $size = ($margin * $leverage) / $entryPrice;

            return FuturesPosition::create([
                'workspace_id' => $data['workspace_id'],
                'created_by_user_id' => $data['created_by_user_id'],
                'asset_id' => $asset->id,
                'direction' => $direction,
                'leverage' => $leverage,
                'entry_price' => $entryPrice,
                'size' => $size,
                'margin' => $margin,
                'liquidation_price' => $liqPrice,
                'status' => 'OPEN'
            ]);
        });
    }

    /**
     * Pozisyonu anlık fiyatla kapat.
     */
    public function closePosition(string $positionId): FuturesPosition
    {
        return DB::transaction(function () use ($positionId) {
            $position = FuturesPosition::findOrFail($positionId);

            if ($position->status !== 'OPEN') {
                throw new RuntimeException("Sadece açık pozisyonlar kapatılabilir.");
            }

            // Canlı kapanış fiyatını al
            $currentPrice = $this->getFreshPrice($position->asset);

            // K/Z hesapla
            $calc = $this->calculatePnL($position, $currentPrice);

            if ($calc['is_liquidated']) {
                $position->status = 'LIQUIDATED';
                $position->realized_pnl = -$position->margin;
            } else {
                $position->status = 'CLOSED';
                $position->realized_pnl = $calc['pnl_amount'];
            }

            $position->closed_at = now();
            $position->save();

            return $position;
        });
    }

    /**
     * Workspace'e ait tüm açık pozisyonları canlı K/Z verileriyle getir.
     * Likidasyon durumunu otomatik tetikler!
     */
    public function getActivePositionsWithPnL(string $workspaceId): Collection
    {
        $positions = FuturesPosition::where('workspace_id', $workspaceId)
            ->where('status', 'OPEN')
            ->with('asset')
            ->get();

        return $positions->map(function ($position) {
            try {
                $currentPrice = $this->getFreshPrice($position->asset);
                $calc = $this->calculatePnL($position, $currentPrice);

                // Eğer pozisyon likidasyona uğramışsa DB'yi güncelle!
                if ($calc['is_liquidated']) {
                    DB::transaction(function () use ($position) {
                        $position->status = 'LIQUIDATED';
                        $position->realized_pnl = -$position->margin;
                        $position->closed_at = now();
                        $position->save();
                    });

                    $position->status = 'LIQUIDATED';
                    $position->realized_pnl = -$position->margin;
                    $position->closed_at = now();
                }

                $position->current_price = $currentPrice;
                $position->pnl_amount = $calc['pnl_amount'];
                $position->pnl_percentage = $calc['pnl_percentage'];
                $position->is_liquidated = $calc['is_liquidated'];

            } catch (\Exception $e) {
                // Fiyat alınamazsa sıfır PnL göster
                $position->current_price = $position->entry_price;
                $position->pnl_amount = 0.0;
                $position->pnl_percentage = 0.0;
                $position->is_liquidated = false;
            }

            return $position;
        });
    }
}
