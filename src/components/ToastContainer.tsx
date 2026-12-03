import React, { useEffect, useState } from 'react';
import { ToastService } from '../services/toastService';
import type { ToastItem } from '../types';

export const ToastContainer: React.FC = () => {
    const [toasts, setToasts] = useState<ToastItem[]>([]);

    useEffect(() => {
        return ToastService.subscribe(setToasts);
    }, []);

    return (
        <div id="toast-container" className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 pointer-events-none">
            {toasts.map(toast => {
                const colorClass = toast.type === 'success'
                    ? 'bg-white/95 dark:bg-emerald-950/95 border-emerald-400 dark:border-emerald-500/50 text-emerald-900 dark:text-emerald-200'
                    : toast.type === 'error'
                        ? 'bg-white/95 dark:bg-rose-950/95 border-rose-400 dark:border-rose-500/50 text-rose-900 dark:text-rose-200'
                        : 'bg-white/95 dark:bg-slate-900/95 border-indigo-400 dark:border-indigo-500/50 text-slate-800 dark:text-indigo-200';
                const iconClass = toast.type === 'success'
                    ? 'ph-check-circle text-emerald-600 dark:text-emerald-400'
                    : toast.type === 'error'
                        ? 'ph-warning-circle text-rose-600 dark:text-rose-400'
                        : 'ph-info text-indigo-600 dark:text-indigo-400';

                return (
                    <div
                        key={toast.id}
                        className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-xl backdrop-blur-md text-xs font-medium transition-all duration-200 ${colorClass}`}
                    >
                        <i className={`ph-bold ${iconClass} text-base shrink-0`} />
                        <span>{toast.message}</span>
                    </div>
                );
            })}
        </div>
    );
};
