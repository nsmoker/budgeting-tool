import type { ToastItem, ToastType } from '../types';
import { Utils } from '../utils';

type ToastListener = (toasts: ToastItem[]) => void;

class ToastBus {
    private _toasts: ToastItem[] = [];
    private _listeners = new Set<ToastListener>();

    subscribe(fn: ToastListener): () => void {
        this._listeners.add(fn);
        fn(this._toasts);
        return () => this._listeners.delete(fn);
    }

    show(message: string, type: ToastType = 'info'): void {
        const id = Utils.makeId('toast');
        this._toasts = [...this._toasts, { id, message, type }];
        this._emit();
        setTimeout(() => {
            this.dismiss(id);
        }, 3200);
    }

    dismiss(id: string): void {
        this._toasts = this._toasts.filter(t => t.id !== id);
        this._emit();
    }

    private _emit(): void {
        this._listeners.forEach(fn => fn(this._toasts));
    }
}

export const ToastService = new ToastBus();
