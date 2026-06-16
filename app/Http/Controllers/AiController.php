<?php

namespace App\Http\Controllers;

use App\Services\AiService;
use App\Services\ExpenseService;
use App\Models\Account;
use App\Models\Category;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;

class AiController extends Controller
{
    private AiService $aiService;
    private ExpenseService $expenseService;

    public function __construct(AiService $aiService, ExpenseService $expenseService)
    {
        $this->aiService = $aiService;
        $this->expenseService = $expenseService;
    }

    /**
     * Parse natural language transaction via AI.
     */
    public function parseTransaction(Request $request): JsonResponse
    {
        $request->validate([
            'prompt' => 'nullable|string|max:1000',
            'file' => 'nullable|file|mimes:jpeg,png,jpg,pdf,mp3,ogg,wav|max:5120' // 5MB limit
        ]);

        $prompt = $request->input('prompt');
        $mimeType = null;
        $base64Data = null;

        if ($request->hasFile('file')) {
            $file = $request->file('file');
            $mimeType = $file->getMimeType();
            $base64Data = base64_encode(file_get_contents($file->getRealPath()));
        }

        if (empty($prompt) && empty($base64Data)) {
            return response()->json([
                'success' => false,
                'message' => 'Lütfen bir metin girin veya dosya yükleyin.'
            ], 422);
        }

        $result = $this->aiService->parseTransaction($prompt, Auth::user(), $mimeType, $base64Data);

        if ($result) {
            return response()->json([
                'success' => true,
                'parsed' => $result
            ]);
        }

        return response()->json([
            'success' => false,
            'message' => 'Yapay zeka bu işlemi anlayamadı. Lütfen daha açık yazın veya daha net bir fotoğraf/ses gönderin.'
        ], 422);
    }

    /**
     * Parse receipt via AI and immediately store it as an expense.
     */
    public function scanAndStoreExpense(Request $request): JsonResponse
    {
        $request->validate([
            'file' => 'required|file|mimes:jpeg,png,jpg,pdf|max:5120'
        ]);

        $file = $request->file('file');
        $mimeType = $file->getMimeType();
        $base64Data = base64_encode(file_get_contents($file->getRealPath()));
        $user = Auth::user();
        $workspaceId = $user->current_workspace_id;

        // Ensure user has an account
        $account = Account::where('workspace_id', $workspaceId)->where('is_active', true)->first();
        if (!$account) {
            $account = Account::create([
                'workspace_id' => $workspaceId,
                'name' => 'Ana Kasa',
                'type' => 'CASH',
                'currency' => $user->base_currency ?? 'TRY',
                'balance' => 0,
                'is_active' => true,
                'created_by_user_id' => $user->id,
            ]);
        }

        $result = $this->aiService->parseTransaction("Sadece ekteki fişi/faturayı oku ve gider olarak kaydet.", $user, $mimeType, $base64Data);

        if (!$result || !isset($result['amount'])) {
            return response()->json([
                'success' => false,
                'message' => 'Yapay zeka fişi okuyamadı. Lütfen daha net bir fotoğraf yükleyin.'
            ], 422);
        }

        // Determine category
        $categoryId = $result['category_id'] ?? null;
        if (!$categoryId) {
            // Find first active expense category
            $category = Category::where('direction', 'EXPENSE')->where('is_active', true)->first();
            if ($category) {
                $categoryId = $category->id;
            } else {
                return response()->json(['success' => false, 'message' => 'Sistemde hiç gider kategorisi bulunamadı.'], 422);
            }
        }

        // Store transaction
        try {
            $transactionData = [
                'workspace_id' => $workspaceId,
                'account_id' => $account->id,
                'category_id' => $categoryId,
                'amount' => $result['amount'],
                'currency' => $result['currency'] ?? $user->base_currency ?? 'TRY',
                'notes' => $result['note'] ?? 'Fiş taraması ile eklendi',
                'expense_date' => $result['date'] ?? now()->format('Y-m-d'),
            ];

            $expense = $this->expenseService->store($transactionData);

            return response()->json([
                'success' => true,
                'message' => 'Fiş başarıyla okundu ve kaydedildi.',
                'data' => $expense
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => 'İşlem kaydedilirken bir hata oluştu: ' . $e->getMessage()
            ], 500);
        }
    }
}
