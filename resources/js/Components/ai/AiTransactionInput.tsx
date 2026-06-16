import { useState } from 'react';
import axios from 'axios';
import { Sparkles, Loader2, Send } from 'lucide-react';

interface AiParsedResult {
    type: string;
    amount: number;
    currency: string;
    category_name: string;
    date: string;
    note: string;
}

interface AiTransactionInputProps {
    onParsed: (data: AiParsedResult) => void;
}

export default function AiTransactionInput({ onParsed }: AiTransactionInputProps) {
    const [prompt, setPrompt] = useState('');
    const [file, setFile] = useState<File | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSend = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        
        if ((!prompt.trim() && !file) || isLoading) return;

        setIsLoading(true);
        setError('');

        try {
            const formData = new FormData();
            if (prompt.trim()) formData.append('prompt', prompt);
            if (file) formData.append('file', file);

            const { data } = await axios.post('/api/ai/parse', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });

            if (data.success && data.parsed) {
                onParsed(data.parsed);
                setPrompt('');
                setFile(null);
            }
        } catch (err: any) {
             setError(err.response?.data?.message || 'Yapay zeka ile iletişim kurulamadı.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="w-full rounded-2xl bg-gradient-to-br from-indigo-500/10 to-purple-500/10 border border-indigo-500/20 p-4">
            <div className="flex items-start gap-3 mb-3">
                <div className="bg-indigo-500/20 p-2 rounded-lg text-indigo-400">
                    <Sparkles size={20} />
                </div>
                <div>
                    <h4 className="text-gray-900 dark:text-white font-medium text-sm">Yapay Zeka Asistanı</h4>
                    <p className="text-gray-600 dark:text-slate-400 text-xs mt-0.5">"Market 850 TL" yazın veya fiş/fatura fotoğrafı yükleyin.</p>
                </div>
            </div>

            <form onSubmit={handleSend} className="relative">
                <input
                    type="text"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Gelir/gider detayını yaz..."
                    disabled={isLoading}
                    className="w-full bg-gray-50 dark:bg-slate-950/50 border border-gray-200 dark:border-slate-800 text-gray-800 dark:text-slate-200 text-sm rounded-xl py-3 pl-4 pr-20 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none placeholder:text-slate-600 transition-all disabled:opacity-50"
                />
                
                <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    <label className="p-1.5 text-slate-400 hover:text-indigo-400 hover:bg-indigo-500/10 rounded-lg cursor-pointer transition-colors">
                        <input 
                            type="file" 
                            accept="image/*" 
                            className="hidden" 
                            onChange={(e) => setFile(e.target.files?.[0] || null)}
                            disabled={isLoading}
                        />
                        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>
                    </label>
                    <button
                        type="submit"
                        disabled={isLoading || (!prompt.trim() && !file)}
                        className="p-1.5 text-indigo-400 hover:text-indigo-300 hover:bg-indigo-500/20 rounded-lg transition-colors disabled:opacity-50 disabled:hover:bg-transparent"
                    >
                        {isLoading ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                    </button>
                </div>
            </form>

            {file && (
                <div className="mt-2 flex items-center justify-between bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20 rounded-lg py-1.5 px-3">
                    <span className="text-xs text-indigo-600 dark:text-indigo-300 truncate max-w-[200px]">{file.name}</span>
                    <button type="button" onClick={() => setFile(null)} className="text-indigo-400 hover:text-rose-400">
                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
                    </button>
                </div>
            )}

            {error && (
                <div className="mt-3 text-xs text-rose-400 bg-rose-500/10 px-3 py-2 rounded-lg border border-rose-500/20">
                    {error}
                </div>
            )}
        </div>
    );
}
