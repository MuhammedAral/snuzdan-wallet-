<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class TelegramService
{
    private string $botToken;
    private string $apiUrl;

    public function __construct()
    {
        $this->botToken = env('TELEGRAM_BOT_TOKEN', '');
        $this->apiUrl = "https://api.telegram.org/bot{$this->botToken}/";
    }

    public function sendMessage(string $chatId, string $text): bool
    {
        if (empty($this->botToken)) {
            return false;
        }

        $response = Http::post($this->apiUrl . 'sendMessage', [
            'chat_id' => $chatId,
            'text' => $text,
        ]);

        if (!$response->successful()) {
            Log::error('Telegram Send Message Error: ' . $response->body());
            return false;
        }

        return true;
    }

    public function getFileUrl(string $fileId): ?string
    {
        if (empty($this->botToken)) {
            return null;
        }

        $response = Http::get($this->apiUrl . 'getFile', [
            'file_id' => $fileId,
        ]);

        if ($response->successful()) {
            $filePath = $response->json('result.file_path');
            if ($filePath) {
                return "https://api.telegram.org/file/bot{$this->botToken}/{$filePath}";
            }
        }

        return null;
    }

    public function downloadFileAsBase64(string $fileUrl): ?string
    {
        try {
            $fileContents = Http::get($fileUrl)->body();
            return base64_encode($fileContents);
        } catch (\Exception $e) {
            Log::error('Telegram File Download Error: ' . $e->getMessage());
            return null;
        }
    }
}
