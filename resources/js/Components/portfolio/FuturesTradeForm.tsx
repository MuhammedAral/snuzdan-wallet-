import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { Search, X, ChevronDown, TrendingUp, AlertTriangle } from 'lucide-react';

interface Asset {
    id: string;
    asset_class: string;
    symbol: string;
    name: string;
    base_currency: string;
}

interface FuturesTradeFormProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

const ASSET_CLASS_BADGES: Record<string, { label: string; color: string }> = {
    CRYPTO: { label: 'Kripto', color: 'bg-orange-500/10 text-orange-400 border-orange-500/20' },
    STOCK: { label: 'Hisse', color: 'bg-blue-500/10 text-blue-400 border-blue-500/20' },
    FX: { label: 'Döviz', color: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' },
};

const FuturesTradeForm: React.FC<FuturesTradeFormProps> = ({ isOpen, onClose, onSuccess }) => {
    const [direction, setDirection] = useState<'LONG' | 'SHORT'>('LONG');
    const [margin, setMargin] = useState('100');
    const [leverage, setLeverage] = useState(10);
    
    // Autocomplete states
    const [assetSearch, setAssetSearch] = useState('');
    const [assetResults, setAssetResults] = useState<Asset[]>([]);
    const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
    const [showDropdown, setShowDropdown] = useState(false);
    const [searchLoading, setSearchLoading] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Live asset price states
    const [livePrice, setLivePrice] = useState<number | null>(null);
    const [priceLoading, setPriceLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState('');

    // Fetch assets on mount/search
    useEffect(() => {
        if (searchTimeoutRef.current) {
            clearTimeout(searchTimeoutRef.current);
        }

        searchTimeoutRef.current = setTimeout(async () => {
            try {
                setSearchLoading(true);
                const query = assetSearch ? `?search=${encodeURIComponent(assetSearch)}` : '';
                const { data } = await axios.get(`/api/assets${query}`);
                setAssetResults(data);
            } catch (e) {
                setAssetResults([]);
            } finally {
                setSearchLoading(false);
            }
        }, assetSearch ? 300 : 100);

        return () => {
            if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
        };
    }, [assetSearch]);

    // Fetch price of selected asset
    useEffect(() => {
        if (!selectedAsset) {
            setLivePrice(null);
            return;
        }

        const fetchAssetPrice = async () => {
            try {
                setPriceLoading(true);
                const { data } = await axios.get(`/api/assets/${selectedAsset.id}/price`);
                setLivePrice(data.price);
            } catch (e) {
                setLivePrice(null);
            } finally {
                setPriceLoading(false);
            }
        };

        fetchAssetPrice();
    }, [selectedAsset]);

    // Handle outside click to close dropdown
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setShowDropdown(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleAssetSelect = (asset: Asset) => {
        setSelectedAsset(asset);
        setAssetSearch('');
        setShowDropdown(false);
        setFormError('');
    };

    const clearAssetSelection = () => {
        setSelectedAsset(null);
        setLivePrice(null);
    };

    // Math calculations
    const entryPrice = livePrice || 0;
    const marginNum = parseFloat(margin) || 0;
    const size = entryPrice > 0 ? (marginNum * leverage) / entryPrice : 0;
    
    // Liq price formula:
    // Long: Entry * (1 - 1/Lev)
    // Short: Entry * (1 + 1/Lev)
    const liquidationPrice = entryPrice > 0
        ? direction === 'LONG'
            ? entryPrice * (1 - 1 / leverage)
            : entryPrice * (1 + 1 / leverage)
        : 0;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedAsset) {
            setFormError('Lütfen bir varlık seçin.');
            return;
        }
        if (marginNum <= 0) {
            setFormError('Teminat tutarı 0\'dan büyük olmalıdır.');
            return;
        }

        setSubmitting(true);
        setFormError('');

        try {
            await axios.post('/api/futures/positions', {
                asset_id: selectedAsset.id,
                direction,
                leverage,
                margin: marginNum,
            });

            onSuccess();
            onClose();
        } catch (err: any) {
            setFormError(err.response?.data?.message || 'İşlem gerçekleştirilemedi.');
        } finally {
            setSubmitting(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

            <div className="relative bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-lg mx-4 p-6 border border-gray-200 dark:border-slate-800 text-gray-900 dark:text-slate-100 overflow-hidden">
                <div className="flex items-center justify-between mb-6">
                    <h2 className="text-xl font-bold flex items-center gap-2">
                        <TrendingUp className="text-purple-500" size={24} />
                        Kaldıraçlı İşlem Aç (Futures)
                    </h2>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors">
                        <X size={22} />
                    </button>
                </div>

                {formError && (
                    <div className="mb-4 bg-red-500/10 border border-red-500/20 text-red-500 rounded-xl p-3 text-sm flex items-center gap-2">
                        <AlertTriangle size={16} />
                        {formError}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5">
                    {/* Direction Toggle */}
                    <div className="flex gap-2 p-1 bg-gray-100 dark:bg-slate-800 rounded-xl">
                        <button
                            type="button"
                            onClick={() => setDirection('LONG')}
                            className={`flex-1 py-3 rounded-lg text-sm font-semibold transition-all ${
                                direction === 'LONG'
                                    ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20'
                                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'
                            }`}
                        >
                            LONG (Yükseliş)
                        </button>
                        <button
                            type="button"
                            onClick={() => setDirection('SHORT')}
                            className={`flex-1 py-3 rounded-lg text-sm font-semibold transition-all ${
                                direction === 'SHORT'
                                    ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/20'
                                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'
                            }`}
                        >
                            SHORT (Düşüş)
                        </button>
                    </div>

                    {/* Autocomplete Search */}
                    <div ref={dropdownRef} className="relative">
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                            Yatırım Aracı
                        </label>

                        {selectedAsset ? (
                            <div className="flex items-center gap-3 px-4 py-3 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl">
                                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center text-white text-xs font-bold font-mono">
                                    {selectedAsset.symbol.slice(0, 2)}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                        <span className="text-sm font-bold text-gray-900 dark:text-white">{selectedAsset.symbol}</span>
                                        <span className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold uppercase ${ASSET_CLASS_BADGES[selectedAsset.asset_class]?.color || 'bg-gray-100 text-gray-400'}`}>
                                            {ASSET_CLASS_BADGES[selectedAsset.asset_class]?.label || selectedAsset.asset_class}
                                        </span>
                                    </div>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{selectedAsset.name}</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={clearAssetSelection}
                                    className="text-gray-400 hover:text-rose-500 transition-colors p-1"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                        ) : (
                            <div className="relative">
                                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                <input
                                    type="text"
                                    value={assetSearch}
                                    onChange={(e) => {
                                        setAssetSearch(e.target.value);
                                        setShowDropdown(true);
                                    }}
                                    onFocus={() => setShowDropdown(true)}
                                    placeholder="Varlık ara... (BTC, ETH, AAPL, THYAO)"
                                    className="w-full pl-10 pr-4 py-3 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all outline-none"
                                />
                                <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            </div>
                        )}

                        {showDropdown && !selectedAsset && (
                            <div className="absolute z-20 w-full mt-1 bg-white dark:bg-slate-850 border border-gray-200 dark:border-slate-750 rounded-xl shadow-xl max-h-60 overflow-y-auto">
                                {searchLoading ? (
                                    <div className="p-3 text-center text-sm text-gray-400 animate-pulse">Aranıyor...</div>
                                ) : assetResults.length === 0 ? (
                                    <div className="p-4 text-center text-sm text-gray-400">
                                        Aradığınız varlık bulunamadı.
                                    </div>
                                ) : (
                                    assetResults.map((asset) => (
                                        <button
                                            key={asset.id}
                                            type="button"
                                            onClick={() => handleAssetSelect(asset)}
                                            className="w-full flex items-center gap-3 px-3 py-3 hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors text-left"
                                        >
                                            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-500/10 to-purple-500/10 flex items-center justify-center shrink-0">
                                                <span className="text-[10px] font-bold text-purple-400">{asset.symbol.slice(0, 2)}</span>
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <span className="text-sm font-semibold text-gray-900 dark:text-white">{asset.symbol}</span>
                                                <span className="text-xs text-gray-500 dark:text-gray-400 ml-2 truncate">{asset.name}</span>
                                            </div>
                                            <span className={`text-[10px] px-1.5 py-0.5 rounded border font-medium shrink-0 ${ASSET_CLASS_BADGES[asset.asset_class]?.color || 'bg-gray-100 text-gray-400'}`}>
                                                {ASSET_CLASS_BADGES[asset.asset_class]?.label || asset.asset_class}
                                            </span>
                                        </button>
                                    ))
                                )}
                            </div>
                        )}
                    </div>

                    {/* Leverage Slider */}
                    <div>
                        <div className="flex items-center justify-between mb-1.5">
                            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                Kaldıraç Oranı (Leverage)
                            </label>
                            <span className="text-sm font-black font-mono text-purple-400">
                                {leverage}x
                            </span>
                        </div>
                        <input
                            type="range"
                            min="1"
                            max="125"
                            value={leverage}
                            onChange={(e) => setLeverage(parseInt(e.target.value))}
                            className="w-full h-2 bg-gray-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-purple-500"
                        />
                        <div className="flex justify-between text-[10px] text-gray-400 font-mono mt-1 px-1">
                            <span>1x</span>
                            <span>25x</span>
                            <span>50x</span>
                            <span>75x</span>
                            <span>100x</span>
                            <span>125x</span>
                        </div>
                    </div>

                    {/* Margin Input */}
                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                            Teminat Tutarı (Margin)
                        </label>
                        <div className="relative">
                            <input
                                type="number"
                                step="any"
                                value={margin}
                                onChange={(e) => setMargin(e.target.value)}
                                placeholder="100.00"
                                className="w-full px-4 py-3 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all outline-none"
                            />
                            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                                {selectedAsset ? selectedAsset.base_currency : 'USDT'}
                            </span>
                        </div>
                    </div>

                    {/* Live Preview Panel */}
                    {selectedAsset && (
                        <div className="bg-slate-50 dark:bg-slate-800/40 rounded-2xl p-4 border border-gray-200/50 dark:border-slate-700/50 space-y-2.5 font-mono text-xs">
                            <div className="flex justify-between">
                                <span className="text-gray-500 dark:text-gray-400">Giriş Fiyatı (Entry):</span>
                                <span className="font-bold text-gray-900 dark:text-white">
                                    {priceLoading ? 'Hesaplanıyor...' : livePrice ? `${livePrice.toLocaleString('en-US', { minimumFractionDigits: 2 })} ${selectedAsset.base_currency}` : 'N/A'}
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-gray-500 dark:text-gray-400">Pozisyon Büyüklüğü:</span>
                                <span className="font-bold text-purple-400">
                                    {size.toFixed(6)} {selectedAsset.symbol}
                                </span>
                            </div>
                            <div className="flex justify-between items-center border-t border-gray-200/30 dark:border-slate-750 pt-2">
                                <span className="text-rose-500 font-semibold">Likidasyon Fiyatı (Liq):</span>
                                <span className="font-black text-rose-500 text-sm">
                                    {liquidationPrice > 0 ? `${liquidationPrice.toLocaleString('en-US', { minimumFractionDigits: 2 })} ${selectedAsset.base_currency}` : 'N/A'}
                                </span>
                            </div>
                        </div>
                    )}

                    {/* Submit Button */}
                    <button
                        type="submit"
                        disabled={submitting || priceLoading}
                        className={`w-full py-4 rounded-2xl text-white font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-lg ${
                            direction === 'LONG'
                                ? 'bg-emerald-500 hover:bg-emerald-600 shadow-emerald-500/20 disabled:bg-emerald-400/50'
                                : 'bg-rose-500 hover:bg-rose-600 shadow-rose-500/20 disabled:bg-rose-400/50'
                        } disabled:cursor-not-allowed`}
                    >
                        {submitting ? 'Pozisyon Açılıyor...' : `${direction === 'LONG' ? 'LONG' : 'SHORT'} Pozisyon Aç`}
                    </button>
                </form>
            </div>
        </div>
    );
};

export default FuturesTradeForm;
