<?php

namespace App\Http\Controllers;

use App\Models\Account;
use App\Models\User;
use App\Services\AiService;
use App\Services\ExpenseService;
use App\Services\IncomeService;
use App\Services\TelegramService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;

class TelegramWebhookController extends Controller
{
    public function __construct(
        private TelegramService $telegramService,
        private AiService $aiService,
        private ExpenseService $expenseService,
        private IncomeService $incomeService
    ) {}

    public function handle(Request $request)
    {
        $update = $request->all();

        if (!isset($update['message'])) {
            return response()->json(['status' => 'ok']);
        }

        $message = $update['message'];
        $chatId = $message['chat']['id'];
        $telegramUsername = $message['from']['username'] ?? null;
        $telegramId = (string) $message['from']['id'];

        // Kullanıcıyı bul
        $user = User::where('telegram_id', $telegramId)
            ->orWhere('telegram_username', $telegramUsername)
            ->first();

        if (!$user) {
            $this->telegramService->sendMessage($chatId, "Merhaba! Hesabınız bulunamadı. Lütfen web uygulamasından Ayarlar'a girerek Telegram Kullanıcı Adınızı veya ID'nizi ({$telegramId}) kaydedin.");
            return response()->json(['status' => 'ok']);
        }

        // Kullanıcının aktif workspace ve hesabını bul
        $workspaceId = $user->current_workspace_id;
        $account = Account::where('workspace_id', $workspaceId)->where('is_active', true)->first();

        if (!$account) {
            // Eğer hesap yoksa, otomatik olarak varsayılan bir 'Ana Kasa' oluştur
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

        // Mesaj tipini belirle
        $text = $message['text'] ?? null;
        $fileId = null;
        $mimeType = null;

        if (isset($message['photo'])) {
            // Fotoğrafın en yüksek çözünürlüklü halini al
            $photo = end($message['photo']);
            $fileId = $photo['file_id'];
            $mimeType = 'image/jpeg';
        } elseif (isset($message['voice'])) {
            $fileId = $message['voice']['file_id'];
            $mimeType = $message['voice']['mime_type'] ?? 'audio/ogg';
        } elseif (isset($message['document'])) {
            $fileId = $message['document']['file_id'];
            $mimeType = $message['document']['mime_type'];
        }

        $base64Data = null;
        if ($fileId) {
            $fileUrl = $this->telegramService->getFileUrl($fileId);
            if ($fileUrl) {
                $base64Data = $this->telegramService->downloadFileAsBase64($fileUrl);
            }
        }

        if (empty($text) && empty($base64Data)) {
            $this->telegramService->sendMessage($chatId, "Lütfen harcamanızı metin, ses veya fotoğraf olarak gönderin.");
            return response()->json(['status' => 'ok']);
        }

        // İşlemi AI'a gönder
        $this->telegramService->sendMessage($chatId, "⏳ İşleminiz yapay zeka tarafından analiz ediliyor...");

        // Service login olmak istiyor (Auth::user)
        Auth::login($user);

        $parsedData = $this->aiService->parseTransaction($text, $user, $mimeType, $base64Data);

        if (!$parsedData) {
            $this->telegramService->sendMessage($chatId, "❌ Yapay zeka bu mesajı anlayamadı. Lütfen daha net bir şekilde yazın veya tekrar deneyin.");
            return response()->json(['status' => 'ok']);
        }

        // Veritabanına kaydet
        try {
            $savedCount = 0;
            $failedCount = 0;
            $summaryMessages = [];

            foreach ($parsedData as $index => $transactionItem) {
                try {
                    $direction = strtoupper($transactionItem['type'] ?? 'EXPENSE');

                    if ($direction === 'TRADE') {
                        $symbol = strtoupper($transactionItem['asset_symbol'] ?? '');
                        $assetClass = strtoupper($transactionItem['asset_class'] ?? 'CRYPTO');

                        if (empty($symbol)) {
                            $failedCount++;
                            $summaryMessages[] = "❌ İşlem #" . ($index + 1) . ": Yatırım varlığı tespit edilemedi.";
                            continue;
                        }

                        $asset = \App\Models\Asset::where('symbol', $symbol)
                            ->where('asset_class', $assetClass)
                            ->first();

                        if (!$asset) {
                            $asset = \App\Models\Asset::create([
                                'symbol' => $symbol,
                                'asset_class' => $assetClass,
                                'name' => $transactionItem['asset_name'] ?? $symbol,
                                'base_currency' => $assetClass === 'CRYPTO' || $assetClass === 'STOCK' ? 'USD' : ($user->base_currency ?? 'TRY'),
                            ]);
                        }

                        $tradeType = strtoupper($transactionItem['trade_type'] ?? 'BUY');
                        $totalAmount = (float) ($transactionItem['amount'] ?? 0);
                        $quantity = isset($transactionItem['quantity']) && (float) $transactionItem['quantity'] > 0 ? (float) $transactionItem['quantity'] : null;
                        $unitPrice = isset($transactionItem['unit_price']) && (float) $transactionItem['unit_price'] > 0 ? (float) $transactionItem['unit_price'] : null;
                        $txCurrency = strtoupper($transactionItem['currency'] ?? 'USD');

                        if (!$quantity || !$unitPrice) {
                            try {
                                $currentPrice = $asset->latestPrice();
                            } catch (\Exception $e) {
                                $currentPrice = \App\Models\PriceSnapshot::where('asset_id', $asset->id)
                                    ->orderByDesc('fetched_at')
                                    ->value('price') ?? 0;
                            }

                            if ($currentPrice <= 0) {
                                $currentPrice = \App\Models\PriceSnapshot::where('asset_id', $asset->id)
                                    ->orderByDesc('fetched_at')
                                    ->value('price') ?? 0;
                            }

                            if ($currentPrice <= 0) {
                                $currentPrice = 1.0;
                            }

                            $fxService = app(\App\Services\FxService::class);
                            $totalInAssetCurrency = $fxService->convertToBase($totalAmount, $txCurrency, $asset->base_currency);

                            if (!$quantity && !$unitPrice) {
                                $unitPrice = (float) $currentPrice;
                                $quantity = $totalInAssetCurrency / $unitPrice;
                            } elseif (!$quantity) {
                                $quantity = $totalInAssetCurrency / $unitPrice;
                            } elseif (!$unitPrice) {
                                $unitPrice = $totalInAssetCurrency / $quantity;
                            }
                        }

                        $fxService = app(\App\Services\FxService::class);
                        $workspaceBase = $user->base_currency ?? 'TRY';
                        $fxRateToBase = $fxService->getRate($asset->base_currency, $workspaceBase);

                        $finalTotalAmount = $quantity * $unitPrice;

                        $investmentService = app(\App\Services\InvestmentService::class);
                        $tradeData = [
                            'asset_id' => $asset->id,
                            'side' => $tradeType,
                            'quantity' => $quantity,
                            'unit_price' => $unitPrice,
                            'total_amount' => $finalTotalAmount,
                            'fx_rate_to_base' => $fxRateToBase,
                            'commission' => 0.0,
                            'note' => $transactionItem['note'] ?? "Telegram'dan otomatik spot işlem",
                            'transaction_date' => $transactionItem['date'] ?? now()->format('Y-m-d'),
                        ];

                        $transaction = $investmentService->store($tradeData, $user);

                        $sideStr = $tradeType === 'BUY' ? 'Alış (Spot BUY)' : 'Satış (Spot SELL)';
                        $qtyFormatted = number_format($quantity, 6);
                        $totalBaseFormatted = number_format($totalAmount, 2) . ' ' . $txCurrency;

                        $summaryMessages[] = "✅ *Spot {$asset->symbol}:* {$sideStr} | {$qtyFormatted} adet | {$totalBaseFormatted}";
                        $savedCount++;
                        continue;
                    }

                    $direction = $direction === 'INCOME' ? 'INCOME' : 'EXPENSE';
                    $categoryId = $transactionItem['category_id'] ?? null;

                    if (!$categoryId) {
                        $suggestedName = trim($transactionItem['category_name'] ?? 'Diğer');
                        $category = \App\Models\Category::forWorkspace($workspaceId)
                            ->byDirection($direction)
                            ->whereRaw('LOWER(name) = ?', [strtolower($suggestedName)])
                            ->first();

                        if (!$category) {
                            $category = \App\Models\Category::forWorkspace($workspaceId)
                                ->byDirection($direction)
                                ->where(function ($q) {
                                    $q->whereRaw('LOWER(name) LIKE ?', ['%diğer%'])
                                      ->orWhereRaw('LOWER(name) LIKE ?', ['%other%']);
                                })
                                ->first();
                        }

                        if (!$category) {
                            $category = \App\Models\Category::create([
                                'workspace_id' => $workspaceId,
                                'name' => $suggestedName,
                                'icon' => $direction === 'INCOME' ? 'trending-up' : 'shopping-bag',
                                'color' => '#6366f1',
                                'direction' => $direction,
                                'cat_type' => 'CUSTOM',
                                'is_active' => true,
                            ]);
                        }

                        $categoryId = $category->id;
                    }

                    $transactionData = [
                        'workspace_id' => $workspaceId,
                        'account_id' => $account->id,
                        'category_id' => $categoryId,
                        'amount' => $transactionItem['amount'] ?? 0,
                        'currency' => $transactionItem['currency'] ?? $user->base_currency ?? 'TRY',
                        'notes' => $transactionItem['note'] ?? null,
                        'expense_date' => $transactionItem['date'] ?? now()->format('Y-m-d'),
                        'income_date' => $transactionItem['date'] ?? now()->format('Y-m-d'),
                    ];

                    if ($direction === 'INCOME') {
                        $this->incomeService->store($transactionData);
                        $typeStr = 'Gelir';
                    } else {
                        $this->expenseService->store($transactionData);
                        $typeStr = 'Gider';
                    }

                    $amountStr = number_format($transactionItem['amount'] ?? 0, 2) . ' ' . $transactionData['currency'];
                    $summaryMessages[] = "✅ *{$typeStr}:* {$amountStr} | Not: " . ($transactionItem['note'] ?? 'Belirtilmedi');
                    $savedCount++;

                } catch (\Exception $e) {
                    Log::error('Telegram Webhook DB Item Error: ' . $e->getMessage() . "\n" . $e->getTraceAsString());
                    $failedCount++;
                    $summaryMessages[] = "❌ İşlem #" . ($index + 1) . " kaydedilirken hata oluştu.";
                }
            }

            // Send beautiful summary report
            $finalMessage = "📊 *İŞLEM ÖZET RAPORU*\n\n";
            $finalMessage .= "✅ Başarıyla Kaydedilen: *{$savedCount}* adet\n";
            if ($failedCount > 0) {
                $finalMessage .= "❌ Hata Oluşan: *{$failedCount}* adet\n";
            }
            $finalMessage .= "\n" . implode("\n", $summaryMessages);

            $this->telegramService->sendMessage($chatId, $finalMessage);

        } catch (\Exception $e) {
            Log::error('Telegram Webhook DB Error: ' . $e->getMessage() . "\n" . $e->getTraceAsString());
            $this->telegramService->sendMessage($chatId, "❌ İşlemler kaydedilirken genel bir hata oluştu.");
        }

        return response()->json(['status' => 'ok']);
    }
}
