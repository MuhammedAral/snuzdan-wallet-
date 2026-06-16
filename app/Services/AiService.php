<?php

namespace App\Services;

use App\Models\AiInteraction;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class AiService
{
    private string $apiKey;
    private string $baseUrl = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent';

    public function __construct()
    {
        $this->apiKey = env('GEMINI_API_KEY', '');
    }

    /**
     * Parse natural language transaction input, and optionally an image or audio file, into structured JSON data.
     */
    public function parseTransaction(?string $userText, User $user, ?string $mimeType = null, ?string $base64Data = null): ?array
    {
        if (empty($this->apiKey)) {
            Log::warning('GEMINI_API_KEY bulunamadı, AI servisi devre dışı.');
            return null;
        }

        $categories = \App\Models\Category::all(['id', 'name', 'direction'])
            ->map(fn($c) => "{$c->name} (ID: {$c->id}, Tip: {$c->direction})")
            ->implode(', ');

        $prompt = "Sen bir finans asistanısın. Kullanıcının harcama/gelir veya spot yatırım/alım-satım (TRADE) bilgisini ayrıştırıp SADECE JSON formatında dönmen gerekiyor. Asla markdown veya ekstra yazı kullanma, direk [ ile başla.
Mesaj içinde BİRDEN FAZLA harcama veya işlem olabilir (örn: \"700TL taksi 250TL yemek yedim\"). Bu nedenle HER ZAMAN bir JSON ARRAY'i (listesi) dönmelisin. Eğer tek bir işlem varsa bile bunu tek elemanlı bir liste `[ {...} ]` olarak sarıp dönmelisin.

Girdi (metin veya dosya içeriği olabilir): \"{$userText}\"
Mevcut Kategoriler: {$categories}

Şema içerisindeki her bir eleman için kurallar:
Eğer girdi bir yatırım, alım, satım işlemi ise (örn: \"10 dolarlık btc aldım\", \"500 TL'lik Apple hissesi sattım\", \"50 gram altın aldım\"):
- \"type\" değeri \"TRADE\" olmalıdır.
- Yatırım işlem yönünü \"trade_type\" alanında \"BUY\" (Alım) veya \"SELL\" (Satım) olarak belirle.
- Varlığın sembolünü \"asset_symbol\" alanında belirle (örn: \"BTC\", \"ETH\", \"AAPL\", \"GOLD\", \"USD\", \"EUR\").
- Varlığın sınıfını \"asset_class\" alanında belirle (\"CRYPTO\", \"STOCK\", \"FX\").
- Varlığın adını \"asset_name\" alanında Türkçe olarak belirle (örn: \"Bitcoin\", \"Ethereum\", \"Apple Inc.\", \"Gram Altın\").
- Yatırılan/satılan toplam tutarı \"amount\" alanına yaz (örn: 10).
- Bu tutarın para birimini \"currency\" alanına yaz (örn: \"USD\", \"TRY\", \"EUR\").
- Eğer cümleden doğrudan adet veya birim fiyat çıkıyorsa \"quantity\" ve \"unit_price\" alanlarını doldur, yoksa null bırak.
- Tarihi \"date\" alanına \"YYYY-MM-DD\" formatında yaz (bugünün tarihi: " . date('Y-m-d') . ").
- Mantıklı bir açıklamayı \"note\" alanına yaz (örn: \"10 dolarlık btc alışı\").

Eğer kullanıcı bir fiş/fatura fotoğrafı göndermişse veya normal harcama/gelir girdiyse type \"EXPENSE\" veya \"INCOME\" olmalı.

Beklenen JSON Şeması (Her zaman bir array döndür):
[
  {
    \"type\": \"EXPENSE\" VEYA \"INCOME\" VEYA \"TRADE\",
    \"amount\": float (örnek 150.50),
    \"currency\": \"TRY\", \"USD\", \"EUR\" (varsayılan TRY),
    \"category_id\": \"(Yalnızca EXPENSE veya INCOME için) Mevcut kategorilerden işleme en uygun olanın ID'si. Hiçbiri uymuyorsa null bırak.\",
    \"category_name\": \"(Yalnızca EXPENSE veya INCOME için) Kategori önerisi.\",
    \"date\": \"YYYY-MM-DD\" (bugünün tarihini baz al, şu an: " . date('Y-m-d') . "),
    \"note\": \"Orijinal cümleden veya fişten/faturadan/sesten damıtılmış mantıklı bir tek satır not\",
    
    // Sadece type = \"TRADE\" ise doldurulacak alanlar:
    \"trade_type\": \"BUY\" VEYA \"SELL\",
    \"asset_symbol\": \"Asset sembolü (örn: BTC, AAPL, ETH)\",
    \"asset_class\": \"CRYPTO\" VEYA \"STOCK\" VEYA \"FX\",
    \"asset_name\": \"Asset tam adı (örn: Bitcoin, Ethereum, Apple Inc.)\",
    \"quantity\": float VEYA null,
    \"unit_price\": float VEYA null
  }
]";

        $parts = [];
        if (!empty($userText)) {
            $parts[] = ['text' => $prompt];
        } else {
            $parts[] = ['text' => $prompt . "\nSadece ekteki dosyaya bakarak JSON üret."];
        }

        if ($mimeType && $base64Data) {
            $parts[] = [
                'inlineData' => [
                    'mimeType' => $mimeType,
                    'data' => $base64Data,
                ]
            ];
        }

        $payload = [
            'contents' => [
                ['parts' => $parts]
            ]
        ];

        try {
            $response = Http::post("{$this->baseUrl}?key={$this->apiKey}", $payload);
            
            if ($response->successful()) {
                $content = $response->json('candidates.0.content.parts.0.text', '');
                
                // Temizleme: Eğer gemini markdown json block olarak dönerse
                $content = str_replace(['```json', '```'], '', $content);
                $content = trim($content);
                
                $parsedData = json_decode($content, true);

                // Normalizasyon: Eğer tek obje döndüyse array'e sar
                if ($parsedData) {
                    if (isset($parsedData['type'])) {
                        $parsedData = [$parsedData];
                    }

                    // Etkileşimi kaydet
                    AiInteraction::create([
                        'user_id' => $user->id,
                        'prompt' => $userText ?? 'Dosya yüklendi (resim/ses)',
                        'response' => $parsedData,
                        'action_type' => 'PARSE_TRANSACTION',
                    ]);
                    
                    return $parsedData;
                }
            } else {
                Log::error('Gemini API Error: ' . $response->body());
            }
        } catch (\Exception $e) {
            Log::error('AiService Exception: ' . $e->getMessage());
        }

        return null;
    }
}
