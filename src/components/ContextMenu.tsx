import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SelectedNode } from '../types';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '');
const MOD = isMac ? '⌘' : 'Ctrl+';

export interface ContextMenuState {
    x: number;
    y: number;
    node: SelectedNode;
}

interface ContextMenuProps {
    menu: ContextMenuState | null;
    canDeleteGroup: boolean;
    onClose: () => void;
    onCopy: (node: SelectedNode) => void;
    onCut: (node: SelectedNode) => void;
    onPaste: (node: SelectedNode) => void;
    onDuplicate: (node: SelectedNode) => void;
    onDelete: (node: SelectedNode) => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({
    menu,
    canDeleteGroup,
    onClose,
    onCopy,
    onCut,
    onPaste,
    onDuplicate,
    onDelete
}) => {
    const ref = useRef<HTMLDivElement | null>(null);
    const [pos, setPos] = useState({ x: 0, y: 0 });

    useLayoutEffect(() => {
        if (!menu || !ref.current) return;
        const rect = ref.current.getBoundingClientRect();
        const x = Math.max(8, Math.min(menu.x, window.innerWidth - rect.width - 10));
        const y = Math.max(8, Math.min(menu.y, window.innerHeight - rect.height - 10));
        setPos({ x, y });
    }, [menu]);

    useEffect(() => {
        if (!menu) return;
        const handleDown = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) onClose();
        };
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('mousedown', handleDown);
        window.addEventListener('keydown', handleKey);
        window.addEventListener('blur', onClose);
        window.addEventListener('scroll', onClose, true);
        return () => {
            window.removeEventListener('mousedown', handleDown);
            window.removeEventListener('keydown', handleKey);
            window.removeEventListener('blur', onClose);
            window.removeEventListener('scroll', onClose, true);
        };
    }, [menu, onClose]);

    if (!menu) return null;

    const { node } = menu;
    const kindLabel = node.kind === 'goal' ? 'Goal' : node.kind === 'group' ? 'Priority Step' : 'Bill';
    const canDelete = node.kind !== 'group' || canDeleteGroup;

    return (
        <div
            ref={ref}
            style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
            className="fixed z-50 min-w-[205px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-2xl p-1.5 text-xs"
        >
            <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {kindLabel} Actions
            </div>
            <button
                type="button"
                onClick={() => { onClose(); onCopy(node); }}
                className="w-full flex items-center justify-between gap-4 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-500/20 hover:text-indigo-700 dark:hover:text-indigo-200 transition"
            >
                <span className="flex items-center gap-2"><i className="ph-bold ph-copy" /> Copy {kindLabel}</span>
                <span className="text-[10px] font-mono text-slate-400">{MOD}C</span>
            </button>
            <button
                type="button"
                disabled={!canDelete}
                onClick={() => { onClose(); onCut(node); }}
                className="w-full flex items-center justify-between gap-4 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-500/20 hover:text-indigo-700 dark:hover:text-indigo-200 disabled:opacity-35 disabled:pointer-events-none transition"
            >
                <span className="flex items-center gap-2"><i className="ph-bold ph-scissors" /> Cut {kindLabel}</span>
                <span className="text-[10px] font-mono text-slate-400">{MOD}X</span>
            </button>
            <button
                type="button"
                onClick={() => { onClose(); onPaste(node); }}
                className="w-full flex items-center justify-between gap-4 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-500/20 hover:text-indigo-700 dark:hover:text-indigo-200 transition"
            >
                <span className="flex items-center gap-2"><i className="ph-bold ph-clipboard-text" /> Paste Here</span>
                <span className="text-[10px] font-mono text-slate-400">{MOD}V</span>
            </button>
            <button
                type="button"
                onClick={() => { onClose(); onDuplicate(node); }}
                className="w-full flex items-center justify-between gap-4 px-2.5 py-1.5 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-indigo-50 dark:hover:bg-indigo-500/20 hover:text-indigo-700 dark:hover:text-indigo-200 transition"
            >
                <span className="flex items-center gap-2"><i className="ph-bold ph-copy-simple" /> Duplicate</span>
                <span className="text-[10px] font-mono text-slate-400">{MOD}D</span>
            </button>
            <div className="my-1 border-t border-slate-200 dark:border-slate-800" />
            <button
                type="button"
                disabled={!canDelete}
                onClick={() => { onClose(); onDelete(node); }}
                className="w-full flex items-center justify-between gap-4 px-2.5 py-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 disabled:opacity-35 disabled:pointer-events-none transition"
            >
                <span className="flex items-center gap-2"><i className="ph-bold ph-trash" /> Delete {kindLabel}</span>
            </button>
        </div>
    );
};
