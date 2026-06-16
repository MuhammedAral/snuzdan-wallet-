<?php

namespace App\Http\Controllers;

use App\Services\FuturesService;
use App\Models\FuturesPosition;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;

class FuturesController extends Controller
{
    private FuturesService $futuresService;

    public function __construct(FuturesService $futuresService)
    {
        $this->futuresService = $futuresService;
    }

    /**
     * Tüm vadeli işlemleri ve açık pozisyonları listele.
     */
    public function index(): JsonResponse
    {
        $user = Auth::user();
        $workspaceId = $user->current_workspace_id;

        // Açık pozisyonları canlı PnL ile getir
        $activePositions = $this->futuresService->getActivePositionsWithPnL($workspaceId);

        // Kapatılmış veya Likit olmuş geçmiş pozisyonları getir
        $history = FuturesPosition::where('workspace_id', $workspaceId)
            ->whereIn('status', ['CLOSED', 'LIQUIDATED'])
            ->with('asset')
            ->orderByDesc('closed_at')
            ->get();

        return response()->json([
            'success' => true,
            'active' => $activePositions,
            'history' => $history
        ]);
    }

    /**
     * Yeni kaldıraçlı işlem (pozisyon) aç.
     */
    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'asset_id'  => 'required|exists:assets,id',
            'direction' => 'required|in:LONG,SHORT,long,short',
            'leverage'  => 'required|integer|between:1,125',
            'margin'    => 'required|numeric|gt:0',
        ]);

        $user = Auth::user();

        try {
            $position = $this->futuresService->openPosition([
                'workspace_id'       => $user->current_workspace_id,
                'created_by_user_id' => $user->id,
                'asset_id'           => $request->input('asset_id'),
                'direction'          => strtoupper($request->input('direction')),
                'leverage'           => (int) $request->input('leverage'),
                'margin'             => (float) $request->input('margin'),
            ]);

            return response()->json([
                'success' => true,
                'message' => 'Pozisyon başarıyla açıldı.',
                'data'    => $position
            ], 201);

        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'Pozisyon açılırken hata oluştu: ' . $e->getMessage()
            ], 500);
        }
    }

    /**
     * Açık pozisyonu anlık fiyattan kapat.
     */
    public function close(string $id): JsonResponse
    {
        try {
            $position = $this->futuresService->closePosition($id);

            $statusText = $position->status === 'LIQUIDATED' ? 'Likit oldu 💀' : 'Başarıyla kapatıldı.';

            return response()->json([
                'success' => true,
                'message' => "Pozisyon {$statusText}",
                'data'    => $position
            ]);

        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'Pozisyon kapatılamadı: ' . $e->getMessage()
            ], 500);
        }
    }
}
