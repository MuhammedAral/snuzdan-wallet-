<?php

namespace App\Observers;

use App\Models\InvestmentTransaction;
use App\Models\ExpenseTransaction;
use App\Models\IncomeTransaction;
use App\Models\Account;
use App\Models\Category;
use App\Services\FxService;
use Illuminate\Support\Facades\Log;

class InvestmentTransactionObserver
{
    /**
     * Handle the InvestmentTransaction "created" event.
     */
    public function created(InvestmentTransaction $transaction): void
    {
        // 1. Workspace'deki ilk aktif kasayı/hesabı bul (Genelde Ana Kasa)
        $account = Account::where('workspace_id', $transaction->workspace_id)
            ->where('is_active', true)
            ->first();

        if (!$account) {
            Log::warning('Yatırım işlemi için aktif kasa hesabı bulunamadı, bakiye düşülmedi.', [
                'transaction_id' => $transaction->id
            ]);
            return;
        }

        $asset = $transaction->asset;
        if (!$asset) {
            return;
        }

        // 2. Yatırım tutarını varlığın para biriminden kasanın para birimine çevir
        // total_amount varlığın baz para birimi cinsindendir (örn: BTC için USD)
        $amountInAssetCurrency = (float) $transaction->total_amount;
        $fxService = app(FxService::class);
        $amountInAccountCurrency = $fxService->convertToBase(
            $amountInAssetCurrency,
            $asset->base_currency,
            $account->currency
        );

        if ($transaction->side === 'BUY') {
            // Alış işlemi için EXPENSE (Gider) oluştur
            // Yatırım kategorisini bul veya oluştur
            $category = Category::where('workspace_id', $transaction->workspace_id)
                ->where('direction', 'EXPENSE')
                ->where('name', 'Yatırım')
                ->first();

            if (!$category) {
                // Global/sistem kategorisi ara
                $category = Category::whereNull('workspace_id')
                    ->where('direction', 'EXPENSE')
                    ->where('name', 'Yatırım')
                    ->first();
            }

            if (!$category) {
                // Yoksa oluştur
                $category = Category::create([
                    'workspace_id' => $transaction->workspace_id,
                    'name' => 'Yatırım',
                    'icon' => '📈',
                    'color' => '#E67E22',
                    'direction' => 'EXPENSE',
                    'cat_type' => 'CUSTOM'
                ]);
            }

            // Gider işlemini kaydet (Observer otomatik olarak kasa bakiyesini düşecek)
            ExpenseTransaction::create([
                'workspace_id' => $transaction->workspace_id,
                'created_by_user_id' => $transaction->created_by_user_id ?? $account->created_by_user_id,
                'category_id' => $category->id,
                'account_id' => $account->id,
                'amount' => $amountInAccountCurrency,
                'currency' => $account->currency,
                'expense_date' => $transaction->transaction_date,
                'notes' => "Yatırım Alımı: {$asset->symbol} ({$transaction->quantity} adet) [Ref: {$transaction->id}]"
            ]);

            Log::info("Yatırım alış işlemi için gider kaydı oluşturuldu ve kasa bakiyesi güncellendi.", [
                'transaction_id' => $transaction->id,
                'amount' => $amountInAccountCurrency,
                'account' => $account->name
            ]);

        } elseif ($transaction->side === 'SELL') {
            // Satış işlemi için INCOME (Gelir) oluştur
            $category = Category::where('workspace_id', $transaction->workspace_id)
                ->where('direction', 'INCOME')
                ->where('name', 'Yatırım Geliri')
                ->first();

            if (!$category) {
                $category = Category::whereNull('workspace_id')
                    ->where('direction', 'INCOME')
                    ->where('name', 'Yatırım Geliri')
                    ->first();
            }

            if (!$category) {
                $category = Category::create([
                    'workspace_id' => $transaction->workspace_id,
                    'name' => 'Yatırım Geliri',
                    'icon' => '📈',
                    'color' => '#2ECC71',
                    'direction' => 'INCOME',
                    'cat_type' => 'CUSTOM'
                ]);
            }

            // Gelir işlemini kaydet (Observer otomatik olarak kasa bakiyesini artıracak)
            IncomeTransaction::create([
                'workspace_id' => $transaction->workspace_id,
                'created_by_user_id' => $transaction->created_by_user_id ?? $account->created_by_user_id,
                'category_id' => $category->id,
                'account_id' => $account->id,
                'amount' => $amountInAccountCurrency,
                'currency' => $account->currency,
                'income_date' => $transaction->transaction_date,
                'notes' => "Yatırım Satışı: {$asset->symbol} ({$transaction->quantity} adet) [Ref: {$transaction->id}]"
            ]);

            Log::info("Yatırım satış işlemi için gelir kaydı oluşturuldu ve kasa bakiyesi güncellendi.", [
                'transaction_id' => $transaction->id,
                'amount' => $amountInAccountCurrency,
                'account' => $account->name
            ]);
        }
    }

    /**
     * Handle the InvestmentTransaction "updated" event. (Void/iptal durumu için)
     */
    public function updated(InvestmentTransaction $transaction): void
    {
        // Eğer işlem iptal edildiyse (void)
        if ($transaction->wasChanged('is_void') && $transaction->is_void) {
            if ($transaction->side === 'BUY') {
                // Alış iptali için ilgili gider kaydını bul ve iptal et
                $expense = ExpenseTransaction::where('workspace_id', $transaction->workspace_id)
                    ->where('notes', 'like', "%[Ref: {$transaction->id}]%")
                    ->where('is_void', false)
                    ->first();

                if ($expense) {
                    $expense->update([
                        'is_void' => true,
                        'void_reason' => 'Yatırım işlemi iptal edildi.'
                    ]);
                    Log::info("Yatırım iptali sebebiyle ilgili gider kaydı da iptal edildi.", [
                        'transaction_id' => $transaction->id
                    ]);
                }
            } elseif ($transaction->side === 'SELL') {
                // Satış iptali için ilgili gelir kaydını bul ve iptal et
                $income = IncomeTransaction::where('workspace_id', $transaction->workspace_id)
                    ->where('notes', 'like', "%[Ref: {$transaction->id}]%")
                    ->where('is_void', false)
                    ->first();

                if ($income) {
                    $income->update([
                        'is_void' => true,
                        'void_reason' => 'Yatırım işlemi iptal edildi.'
                    ]);
                    Log::info("Yatırım iptali sebebiyle ilgili gelir kaydı da iptal edildi.", [
                        'transaction_id' => $transaction->id
                    ]);
                }
            }
        }
    }
}
