import React, { useState, useEffect } from 'react';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Head } from '@inertiajs/react';
import axios from 'axios';
import AssetClassTabs from '@/Components/portfolio/AssetClassTabs';
import PositionList from '@/Components/portfolio/PositionList';
import TradeEntryForm from '@/Components/portfolio/TradeEntryForm';
import FuturesTradeForm from '@/Components/portfolio/FuturesTradeForm';
import PriceUpdatePanel from '@/Components/portfolio/PriceUpdatePanel';
import TradeHistory from '@/Components/portfolio/TradeHistory';
import AllocationPieChart from '@/Components/portfolio/AllocationPieChart';
import { Position, PortfolioSummary, InvestmentTransaction, AssetClass, PaginatedData } from '@/types/models';
import { TrendingUp, Plus, ShieldAlert, Award, Skull, XCircle } from 'lucide-react';

interface PortfolioPageProps {
    positions: Position[];
    summary: PortfolioSummary;
    transactions?: PaginatedData<InvestmentTransaction>;
}

export default function Index({ positions = [], summary, transactions }: PortfolioPageProps) {
    const [portfolioType, setPortfolioType] = useState<'SPOT' | 'FUTURES'>('SPOT');
    const [activeTab, setActiveTab] = useState<AssetClass | 'ALL'>('ALL');
    
    // Modals
    const [showTradeForm, setShowTradeForm] = useState(false);
    const [showFuturesForm, setShowFuturesForm] = useState(false);
    const [showPricePanel, setShowPricePanel] = useState(false);

    // Futures data states
    const [futuresData, setFuturesData] = useState<{ active: any[], history: any[] }>({ active: [], history: [] });
    const [loadingFutures, setLoadingFutures] = useState(false);
    const [closingId, setClosingId] = useState<string | null>(null);

    const fetchFuturesData = async () => {
        try {
            setLoadingFutures(true);
            const { data } = await axios.get('/api/futures/positions');
            setFuturesData({ active: data.active, history: data.history });
        } catch (e) {
            console.error('Futures veri hatası:', e);
        } finally {
            setLoadingFutures(false);
        }
    };

    useEffect(() => {
        if (portfolioType === 'FUTURES') {
            fetchFuturesData();
            
            const interval = setInterval(() => {
                fetchFuturesData();
            }, 3000); // Dynamic real-time updates every 3 seconds
            
            return () => clearInterval(interval);
        }
    }, [portfolioType]);

    // Live calculations for Futures Dashboard
    const totalFuturesMargin = futuresData.active.reduce((acc, pos) => acc + (pos.margin || 0), 0);
    const totalFuturesPnL = futuresData.active.reduce((acc, pos) => acc + (pos.pnl_amount || 0), 0);
    const futuresIsProfitable = totalFuturesPnL >= 0;

    const handleClosePosition = async (id: string) => {
        if (!confirm('Bu pozisyonu anlık fiyattan kapatmak istediğinize emin misiniz?')) return;
        try {
            setClosingId(id);
            const { data } = await axios.post(`/api/futures/positions/${id}/close`);
            alert(data.message || 'Pozisyon kapatıldı!');
            fetchFuturesData();
        } catch (err: any) {
            alert(err.response?.data?.message || 'Pozisyon kapatılırken hata oluştu.');
        } finally {
            setClosingId(null);
        }
    };

    const formatCurrency = (val: number, currency: string = 'TRY') =>
        new Intl.NumberFormat('tr-TR', { style: 'currency', currency }).format(val);

    const isProfitable = (summary?.total_unrealized ?? 0) >= 0;
    const hasPositions = positions.length > 0;

    return (
        <AuthenticatedLayout
            header={
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <h2 className="text-xl font-semibold leading-tight text-gray-800 dark:text-gray-200">
                            💼 Portföy
                        </h2>
                        
                        {/* Spot/Futures Tab Switcher */}
                        <div className="flex gap-1 p-1 bg-gray-100 dark:bg-gray-800 rounded-xl">
                            <button
                                onClick={() => setPortfolioType('SPOT')}
                                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                                    portfolioType === 'SPOT'
                                        ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                                        : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
                                }`}
                            >
                                SPOT (Normal)
                            </button>
                            <button
                                onClick={() => setPortfolioType('FUTURES')}
                                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                                    portfolioType === 'FUTURES'
                                        ? 'bg-gradient-to-r from-purple-600 to-indigo-600 text-white shadow-md shadow-indigo-500/25 animate-pulse'
                                        : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
                                }`}
                            >
                                <TrendingUp size={12} />
                                FUTURES (Kaldıraçlı)
                            </button>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        {portfolioType === 'SPOT' ? (
                            <>
                                <button
                                    onClick={() => setShowPricePanel(true)}
                                    className="inline-flex items-center gap-2 px-4 py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 text-sm font-medium rounded-lg transition-colors"
                                >
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    </svg>
                                    Fiyat Güncelle
                                </button>
                                <button
                                    onClick={() => setShowTradeForm(true)}
                                    className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors shadow-sm"
                                >
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                    </svg>
                                    İşlem Ekle
                                </button>
                            </>
                        ) : (
                            <button
                                onClick={() => setShowFuturesForm(true)}
                                className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-sm font-medium rounded-lg transition-all shadow-md shadow-indigo-500/25"
                            >
                                <Plus size={16} />
                                Kaldıraçlı İşlem Aç
                            </button>
                        )}
                    </div>
                </div>
            }
        >
            <Head title="Portföy" />

            <div className="py-8">
                <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">

                    {portfolioType === 'SPOT' ? (
                        /* ── SPOT VIEW ── */
                        !hasPositions ? (
                            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-12 text-center">
                                <div className="max-w-md mx-auto">
                                    <div className="text-6xl mb-6 animate-bounce">📈</div>
                                    <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-3">
                                        Yatırım Portföyünüz Boş
                                    </h3>
                                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-8 leading-relaxed">
                                        Kripto, hisse senedi veya döviz yatırımlarınızı buradan takip edebilirsiniz.
                                        İlk işleminizi ekleyerek portföyünüzü oluşturmaya başlayın.
                                    </p>
                                    <button
                                        onClick={() => setShowTradeForm(true)}
                                        className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-sm font-semibold rounded-xl transition-all shadow-lg shadow-blue-500/25"
                                    >
                                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                        </svg>
                                        İlk Yatırımını Ekle
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <>
                                {/* Özet Kartları */}
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
                                        <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">Toplam Portföy Değeri</p>
                                        <p className="text-2xl font-bold text-gray-900 dark:text-white">
                                            {formatCurrency(summary?.total_value ?? 0)}
                                        </p>
                                        <p className="text-xs text-gray-400 mt-1">{summary?.position_count ?? 0} açık pozisyon</p>
                                    </div>
                                    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
                                        <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">Gerçekleşmemiş K/Z</p>
                                        <p className={`text-2xl font-bold ${isProfitable ? 'text-emerald-500' : 'text-red-500'}`}>
                                            {isProfitable ? '+' : ''}{formatCurrency(summary?.total_unrealized ?? 0)}
                                        </p>
                                        <p className="text-xs text-gray-400 mt-1">Açık pozisyonlar</p>
                                    </div>
                                    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
                                        <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">Gerçekleşmiş K/Z (FIFO)</p>
                                        <p className={`text-2xl font-bold ${(summary?.total_realized ?? 0) >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                                            {(summary?.total_realized ?? 0) >= 0 ? '+' : ''}{formatCurrency(summary?.total_realized ?? 0)}
                                        </p>
                                        <p className="text-xs text-gray-400 mt-1">Kapatılan pozisyonlar</p>
                                    </div>
                                </div>

                                <div className="flex flex-col lg:flex-row gap-6">
                                    <div className="flex-1 space-y-4">
                                        <AssetClassTabs activeTab={activeTab} onChange={setActiveTab} />
                                        <PositionList positions={positions} activeTab={activeTab} />
                                    </div>
                                    <div className="lg:w-80">
                                        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
                                            <h3 className="text-sm font-semibold text-gray-900 dark:text-white mb-4">Portföy Dağılımı</h3>
                                            <AllocationPieChart allocation={summary?.allocation ?? {}} totalValue={summary?.total_value ?? 0} />
                                        </div>
                                    </div>
                                </div>

                                <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
                                    <h3 className="text-sm font-semibold text-gray-900 dark:text-white mb-4">📋 İşlem Geçmişi</h3>
                                    <TradeHistory transactions={transactions?.data ?? []} />
                                </div>
                            </>
                        )
                    ) : (
                        /* ── FUTURES VIEW ── */
                        <>
                            {/* Özet Kartları */}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-6 shadow-sm">
                                    <p className="text-sm text-gray-500 dark:text-slate-400 mb-1">Toplam Kaldıraçlı Teminat</p>
                                    <p className="text-2xl font-black text-gray-900 dark:text-white">
                                        {formatCurrency(totalFuturesMargin, 'USD')}
                                    </p>
                                    <p className="text-xs text-slate-400 mt-1">{futuresData.active.length} aktif kaldıraçlı pozisyon</p>
                                </div>
                                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-6 shadow-sm">
                                    <p className="text-sm text-gray-500 dark:text-slate-400 mb-1">Pozisyonlar Canlı K/Z</p>
                                    <p className={`text-2xl font-black ${futuresIsProfitable ? 'text-emerald-500' : 'text-rose-500'} flex items-center gap-1.5`}>
                                        {futuresIsProfitable ? '+' : ''}{formatCurrency(totalFuturesPnL, 'USD')}
                                    </p>
                                    <p className="text-xs text-slate-400 mt-1">Anlık piyasa fiyatları ile</p>
                                </div>
                                <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-6 shadow-sm relative overflow-hidden group">
                                    <p className="text-sm text-gray-500 dark:text-slate-400 mb-1">Likidasyon Riski</p>
                                    {futuresData.active.length > 0 ? (
                                        (() => {
                                            const maxRiskPct = futuresData.active.reduce((max, pos) => {
                                                const entry = pos.entry_price;
                                                const liq = pos.liquidation_price;
                                                const current = pos.current_price;
                                                let risk = 0;
                                                
                                                if (pos.direction === 'LONG') {
                                                    if (current < entry) {
                                                        const totalDist = entry - liq;
                                                        const currentDist = entry - current;
                                                        risk = totalDist > 0 ? (currentDist / totalDist) * 100 : 0;
                                                    }
                                                } else { // SHORT
                                                    if (current > entry) {
                                                        const totalDist = liq - entry;
                                                        const currentDist = current - entry;
                                                        risk = totalDist > 0 ? (currentDist / totalDist) * 100 : 0;
                                                    }
                                                }
                                                
                                                const clampedRisk = Math.max(0, Math.min(100, risk));
                                                return clampedRisk > max ? clampedRisk : max;
                                            }, 0);

                                            let riskText = 'Güvenli 🛡️';
                                            let riskClass = 'text-emerald-500';

                                            if (maxRiskPct >= 80) {
                                                riskText = 'Yüksek Risk! ⚠️';
                                                riskClass = 'text-rose-500 animate-pulse';
                                            } else if (maxRiskPct >= 50) {
                                                riskText = 'Orta Risk ⚠️';
                                                riskClass = 'text-amber-500';
                                            }

                                            return (
                                                <>
                                                    <p className={`text-2xl font-black ${riskClass}`}>
                                                        {riskText}
                                                    </p>
                                                    <p className="text-xs text-slate-400 mt-1">En yüksek risk oranı: %{maxRiskPct.toFixed(1)}</p>
                                                </>
                                            );
                                        })()
                                    ) : (
                                        <>
                                            <p className="text-2xl font-black text-gray-400">Açık İşlem Yok</p>
                                            <p className="text-xs text-slate-400 mt-1">Yeni pozisyon açarak başla</p>
                                        </>
                                    )}
                                </div>
                            </div>

                            {/* Açık Pozisyonlar Tablosu */}
                            <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
                                <div className="flex items-center justify-between mb-4">
                                    <h3 className="text-base font-bold flex items-center gap-2">
                                        <TrendingUp className="text-purple-500" size={18} />
                                        Açık Pozisyonlar
                                    </h3>
                                </div>

                                {loadingFutures && futuresData.active.length === 0 ? (
                                    <div className="text-center py-12 text-sm text-slate-400 animate-pulse">Pozisyonlar yükleniyor...</div>
                                ) : futuresData.active.length === 0 ? (
                                    <div className="text-center py-16">
                                        <ShieldAlert className="mx-auto text-slate-400 mb-3" size={40} />
                                        <p className="text-sm font-semibold text-slate-500">Açık kaldıraçlı pozisyonunuz bulunmuyor.</p>
                                        <p className="text-xs text-slate-400 mt-1">Ekranın üstündeki "Kaldıraçlı İşlem Aç" butonuyla ilk işleminizi girin.</p>
                                    </div>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left border-collapse">
                                            <thead>
                                                <tr className="border-b border-gray-200 dark:border-slate-800 text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                                                    <th className="pb-3">Varlık / Yön</th>
                                                    <th className="pb-3 text-right">Kaldıraç</th>
                                                    <th className="pb-3 text-right">Büyüklük</th>
                                                    <th className="pb-3 text-right">Giriş Fiyatı</th>
                                                    <th className="pb-3 text-right">Canlı Fiyat</th>
                                                    <th className="pb-3 text-right text-rose-500">Likidasyon Fiyatı</th>
                                                    <th className="pb-3 text-right">Teminat (Margin)</th>
                                                    <th className="pb-3 text-right">Canlı K/Z</th>
                                                    <th className="pb-3 text-center">İşlem</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100 dark:divide-slate-850 text-sm">
                                                {futuresData.active.map((pos) => {
                                                    const isLong = pos.direction === 'LONG';
                                                    const isUp = pos.pnl_amount >= 0;
                                                    return (
                                                        <tr key={pos.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/10 transition-colors">
                                                            <td className="py-4">
                                                                <div className="font-bold text-gray-900 dark:text-white flex items-center gap-2">
                                                                    {pos.asset?.symbol}
                                                                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-black border uppercase ${
                                                                        isLong 
                                                                            ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' 
                                                                            : 'bg-rose-500/10 text-rose-500 border-rose-500/20'
                                                                    }`}>
                                                                        {pos.direction}
                                                                    </span>
                                                                </div>
                                                                <span className="text-xs text-slate-400 font-mono">{pos.asset?.name}</span>
                                                            </td>
                                                            <td className="py-4 text-right font-black font-mono text-purple-400">{pos.leverage}x</td>
                                                            <td className="py-4 text-right font-semibold font-mono">{pos.size?.toFixed(4)} {pos.asset?.symbol}</td>
                                                            <td className="py-4 text-right font-semibold font-mono">{formatCurrency(pos.entry_price, pos.asset?.base_currency)}</td>
                                                            <td className="py-4 text-right font-semibold font-mono text-purple-300">{formatCurrency(pos.current_price, pos.asset?.base_currency)}</td>
                                                            <td className="py-4 text-right font-black font-mono text-rose-500">{formatCurrency(pos.liquidation_price, pos.asset?.base_currency)}</td>
                                                            <td className="py-4 text-right font-semibold font-mono">{formatCurrency(pos.margin, pos.asset?.base_currency)}</td>
                                                            <td className={`py-4 text-right font-black font-mono ${isUp ? 'text-emerald-500' : 'text-rose-500'}`}>
                                                                <div>{isUp ? '+' : ''}{pos.pnl_percentage?.toFixed(2)}%</div>
                                                                <div className="text-xs opacity-80">{isUp ? '+' : ''}{formatCurrency(pos.pnl_amount, pos.asset?.base_currency)}</div>
                                                            </td>
                                                            <td className="py-4 text-center">
                                                                <button
                                                                    onClick={() => handleClosePosition(pos.id)}
                                                                    disabled={closingId === pos.id}
                                                                    className="px-3.5 py-1.5 bg-rose-500/10 hover:bg-rose-500 text-rose-500 hover:text-white border border-rose-500/20 rounded-xl text-xs font-bold transition-all disabled:opacity-50"
                                                                >
                                                                    {closingId === pos.id ? 'Kapanıyor...' : 'Pozisyonu Kapat'}
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>

                            {/* Pozisyon Geçmişi */}
                            <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
                                <h3 className="text-base font-bold mb-4 flex items-center gap-2">
                                    <Award className="text-indigo-500" size={18} />
                                    Vadeli İşlem Geçmişi
                                </h3>

                                {loadingFutures && futuresData.history.length === 0 ? (
                                    <div className="text-center py-8 text-sm text-slate-400 animate-pulse">Yükleniyor...</div>
                                ) : futuresData.history.length === 0 ? (
                                    <div className="text-center py-10 text-xs text-slate-400">
                                        Kapatılmış işlem bulunmuyor.
                                    </div>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left border-collapse">
                                            <thead>
                                                <tr className="border-b border-gray-200 dark:border-slate-800 text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                                                    <th className="pb-3">Varlık / Yön</th>
                                                    <th className="pb-3 text-right">Kaldıraç</th>
                                                    <th className="pb-3 text-right">Giriş Fiyatı</th>
                                                    <th className="pb-3 text-right">Teminat</th>
                                                    <th className="pb-3 text-right">Kapanış Tarihi</th>
                                                    <th className="pb-3 text-right">Durum</th>
                                                    <th className="pb-3 text-right">Gerçekleşen K/Z (Realized PnL)</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100 dark:divide-slate-850 text-sm">
                                                {futuresData.history.map((pos) => {
                                                    const isLiq = pos.status === 'LIQUIDATED';
                                                    const isUp = pos.realized_pnl >= 0;
                                                    return (
                                                        <tr key={pos.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/10 transition-colors">
                                                            <td className="py-3">
                                                                <div className="font-bold text-gray-900 dark:text-white flex items-center gap-2">
                                                                    {pos.asset?.symbol}
                                                                    <span className={`text-[9px] px-1 py-0.5 rounded font-black border uppercase ${
                                                                        pos.direction === 'LONG' 
                                                                            ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' 
                                                                            : 'bg-rose-500/10 text-rose-500 border-rose-500/20'
                                                                    }`}>
                                                                        {pos.direction}
                                                                    </span>
                                                                </div>
                                                            </td>
                                                            <td className="py-3 text-right font-mono text-slate-400">{pos.leverage}x</td>
                                                            <td className="py-3 text-right font-mono">{formatCurrency(pos.entry_price, pos.asset?.base_currency)}</td>
                                                            <td className="py-3 text-right font-mono">{formatCurrency(pos.margin, pos.asset?.base_currency)}</td>
                                                            <td className="py-3 text-right text-xs text-slate-400 font-mono">{new Date(pos.closed_at).toLocaleString('tr-TR')}</td>
                                                            <td className="py-3 text-right font-bold">
                                                                {isLiq ? (
                                                                    <span className="text-rose-500 flex items-center justify-end gap-1 text-xs">
                                                                        <Skull size={12} /> LİKİT OLDU 💀
                                                                    </span>
                                                                ) : (
                                                                    <span className="text-emerald-500 flex items-center justify-end gap-1 text-xs">
                                                                        <XCircle size={12} /> KAPATILDI
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td className={`py-3 text-right font-black font-mono ${isUp && !isLiq ? 'text-emerald-500' : 'text-rose-500'}`}>
                                                                {isUp && !isLiq ? '+' : ''}{formatCurrency(pos.realized_pnl, pos.asset?.base_currency)}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        </>
                    )}

                </div>
            </div>

            {/* Modals */}
            <TradeEntryForm isOpen={showTradeForm} onClose={() => setShowTradeForm(false)} />
            <FuturesTradeForm 
                isOpen={showFuturesForm} 
                onClose={() => setShowFuturesForm(false)} 
                onSuccess={fetchFuturesData} 
            />
            <PriceUpdatePanel isOpen={showPricePanel} onClose={() => setShowPricePanel(false)} />
        </AuthenticatedLayout>
    );
}
