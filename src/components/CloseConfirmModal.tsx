import React from 'react';

interface CloseConfirmModalProps {
    isOpen: boolean;
    budgetName: string;
    onSaveAndClose: () => Promise<void>;
    onDiscardAndClose: () => Promise<void>;
    onCancel: () => void;
}

export const CloseConfirmModal: React.FC<CloseConfirmModalProps> = ({
    isOpen,
    budgetName,
    onSaveAndClose,
    onDiscardAndClose,
    onCancel
}) => {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl p-5 space-y-4">
                <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center shrink-0">
                        <i className="ph-bold ph-warning-circle text-amber-600 dark:text-amber-400 text-xl" />
                    </div>
                    <div className="space-y-1">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">Save changes before closing?</h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                            You have unsaved changes in <strong className="text-slate-900 dark:text-white">{budgetName}</strong>. Would you like to save them before exiting?
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                        type="button"
                        onClick={onCancel}
                        className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={() => void onDiscardAndClose()}
                        className="px-3.5 py-2 rounded-xl bg-rose-100 hover:bg-rose-200 dark:bg-rose-500/20 dark:hover:bg-rose-500/30 border border-rose-300 dark:border-rose-500/40 text-rose-800 dark:text-rose-200 text-xs font-semibold transition"
                    >
                        Discard &amp; Close
                    </button>
                    <button
                        type="button"
                        onClick={() => void onSaveAndClose()}
                        className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition"
                    >
                        Save &amp; Close
                    </button>
                </div>
            </div>
        </div>
    );
};
