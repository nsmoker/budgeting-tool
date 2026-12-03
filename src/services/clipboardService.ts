import type { BudgetStore } from '../store';
import type { ExpenseItem, GoalItem, PriorityGroup, SelectedNode } from '../types';
import { Utils } from '../utils';
import { TauriBridge } from './tauriBridge';
import { ToastService } from './toastService';

const NODE_CLIPBOARD_MARKER = '__budgeterNodeV1';

type SerializedNodePayload =
    | { [NODE_CLIPBOARD_MARKER]: true; kind: 'goal'; payload: GoalItem }
    | { [NODE_CLIPBOARD_MARKER]: true; kind: 'group'; payload: { group: PriorityGroup; goals: GoalItem[] } }
    | { [NODE_CLIPBOARD_MARKER]: true; kind: 'expense'; payload: ExpenseItem };

function isEditableElement(el: Element | null): el is HTMLInputElement | HTMLTextAreaElement {
    if (!el) return false;
    if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
    if (el instanceof HTMLInputElement) {
        const type = (el.type || 'text').toLowerCase();
        return ['text', 'number', 'search', 'url', 'email', 'tel', 'password'].includes(type)
            && !el.readOnly && !el.disabled;
    }
    return false;
}

function getInputSelectedText(el: HTMLInputElement | HTMLTextAreaElement): string {
    if (el instanceof HTMLTextAreaElement || el.type !== 'number') {
        try {
            const start = el.selectionStart ?? 0;
            const end = el.selectionEnd ?? 0;
            if (end > start) {
                return el.value.slice(start, end);
            }
        } catch {
            // Fallback below
        }
    }
    return window.getSelection ? (window.getSelection()?.toString() || '') : '';
}

function setNativeInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
    const proto = el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) {
        setter.call(el, value);
    } else {
        el.value = value;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
}

export const ClipboardService = {
    _inMemoryNode: null as SerializedNodePayload | null,

    _serializeNodeFromStore(store: BudgetStore, nodeRef: SelectedNode | null): SerializedNodePayload | null {
        if (!nodeRef) return null;
        if (nodeRef.kind === 'goal') {
            const goal = store.state.goals.find(g => g.id === nodeRef.id);
            if (!goal) return null;
            return {
                [NODE_CLIPBOARD_MARKER]: true,
                kind: 'goal',
                payload: Utils.deepClone(goal)
            };
        }
        if (nodeRef.kind === 'group') {
            const group = store.state.groups.find(g => g.id === nodeRef.id);
            if (!group) return null;
            const goals = store.state.goals
                .filter(g => g.groupId === group.id)
                .map(g => Utils.deepClone(g));
            return {
                [NODE_CLIPBOARD_MARKER]: true,
                kind: 'group',
                payload: {
                    group: Utils.deepClone(group),
                    goals
                }
            };
        }
        if (nodeRef.kind === 'expense') {
            const exp = store.state.expenses.find(e => e.id === nodeRef.id);
            if (!exp) return null;
            return {
                [NODE_CLIPBOARD_MARKER]: true,
                kind: 'expense',
                payload: Utils.deepClone(exp)
            };
        }
        return null;
    },

    _parseNodePayload(text: string): SerializedNodePayload | null {
        if (!text || typeof text !== 'string') return null;
        const trimmed = text.trim();
        if (!trimmed.startsWith('{')) return null;
        try {
            const parsed = JSON.parse(trimmed) as Partial<SerializedNodePayload>;
            if (parsed && parsed[NODE_CLIPBOARD_MARKER] === true && parsed.kind && parsed.payload) {
                return parsed as SerializedNodePayload;
            }
        } catch {
            // Not JSON
        }
        return null;
    },

    async copyNode(store: BudgetStore, nodeRef: SelectedNode | null = null): Promise<boolean> {
        const target = nodeRef || store.getSelectedNode();
        if (!target) {
            ToastService.show('Select a goal, priority step, or bill first to copy it', 'info');
            return false;
        }
        const serialized = this._serializeNodeFromStore(store, target);
        if (!serialized) return false;

        this._inMemoryNode = serialized;
        await TauriBridge.writeClipboardText(JSON.stringify(serialized));

        if (serialized.kind === 'goal') {
            ToastService.show(`Copied goal "${serialized.payload.name || 'Untitled Goal'}"`, 'info');
        } else if (serialized.kind === 'group') {
            const count = serialized.payload.goals.length;
            ToastService.show(`Copied step "${serialized.payload.group.name || 'Step'}" (${count} ${count === 1 ? 'goal' : 'goals'})`, 'info');
        } else if (serialized.kind === 'expense') {
            ToastService.show(`Copied bill "${serialized.payload.name || 'Untitled Bill'}"`, 'info');
        }
        return true;
    },

    async cutNode(store: BudgetStore, nodeRef: SelectedNode | null = null): Promise<boolean> {
        const target = nodeRef || store.getSelectedNode();
        if (!target) {
            ToastService.show('Select a goal, priority step, or bill first to cut it', 'info');
            return false;
        }
        if (target.kind === 'group' && store.state.groups.length <= 1) {
            ToastService.show('Cannot cut the only remaining priority step', 'error');
            return false;
        }
        const ok = await this.copyNode(store, target);
        if (!ok) return false;
        this.deleteNode(store, target, { silent: true });
        ToastService.show('Cut node to clipboard', 'info');
        return true;
    },

    deleteNode(store: BudgetStore, nodeRef: SelectedNode | null = null, { silent = false }: { silent?: boolean } = {}): boolean {
        const target = nodeRef || store.getSelectedNode();
        if (!target) return false;

        if (target.kind === 'goal') {
            const goal = store.state.goals.find(g => g.id === target.id);
            if (!goal) return false;
            store.mutate(s => {
                s.goals = s.goals.filter(g => g.id !== target.id);
            });
            store.clearSelection();
            if (!silent) ToastService.show(`Deleted goal "${goal.name || 'Goal'}"`, 'info');
            return true;
        }

        if (target.kind === 'group') {
            if (store.state.groups.length <= 1) {
                if (!silent) ToastService.show('At least one priority step is required', 'error');
                return false;
            }
            const group = store.state.groups.find(g => g.id === target.id);
            if (!group) return false;
            store.mutate(s => {
                s.groups = s.groups.filter(g => g.id !== target.id);
                const fallbackId = s.groups[0].id;
                s.goals.forEach(g => {
                    if (g.groupId === target.id) g.groupId = fallbackId;
                });
            });
            store.clearSelection();
            if (!silent) ToastService.show(`Deleted step "${group.name || 'Step'}"`, 'info');
            return true;
        }

        if (target.kind === 'expense') {
            const exp = store.state.expenses.find(e => e.id === target.id);
            if (!exp) return false;
            store.mutate(s => {
                s.expenses = s.expenses.filter(e => e.id !== target.id);
            });
            store.clearSelection();
            if (!silent) ToastService.show(`Deleted bill "${exp.name || 'Bill'}"`, 'info');
            return true;
        }

        return false;
    },

    async pasteNode(store: BudgetStore, { targetGroupId = null }: { targetGroupId?: string | null } = {}): Promise<boolean> {
        const clipText = await TauriBridge.readClipboardText();
        const nodeData = this._parseNodePayload(clipText) || this._inMemoryNode;
        if (!nodeData) {
            ToastService.show('Nothing copied to paste — select a goal, step, or bill and press Copy first', 'info');
            return false;
        }

        const sel = store.getSelectedNode();

        if (nodeData.kind === 'goal') {
            const src = Utils.deepClone(nodeData.payload);
            const newId = Utils.makeId('goal');
            let destGroupId = targetGroupId;
            let insertAfterGoalId: string | null = null;

            if (!destGroupId) {
                if (sel?.kind === 'group') {
                    destGroupId = sel.id;
                } else if (sel?.kind === 'goal') {
                    const selGoal = store.state.goals.find(g => g.id === sel.id);
                    if (selGoal) {
                        destGroupId = selGoal.groupId;
                        insertAfterGoalId = selGoal.id;
                    }
                }
            }
            if (!destGroupId || !store.state.groups.some(g => g.id === destGroupId)) {
                destGroupId = store.state.groups.some(g => g.id === src.groupId)
                    ? src.groupId
                    : store.state.groups[0].id;
            }

            const sameStep = src.groupId === destGroupId;
            const baseName = (src.name || 'Goal').replace(/\s*\(Copy\)$/i, '');
            const newGoal: GoalItem = {
                ...src,
                id: newId,
                groupId: destGroupId,
                name: sameStep ? `${baseName} (Copy)` : (src.name || 'Goal')
            };

            store.mutate(s => {
                if (insertAfterGoalId) {
                    const idx = s.goals.findIndex(g => g.id === insertAfterGoalId);
                    if (idx !== -1) {
                        s.goals.splice(idx + 1, 0, newGoal);
                        return;
                    }
                }
                let lastIdx = -1;
                s.goals.forEach((g, idx) => {
                    if (g.groupId === destGroupId) lastIdx = idx;
                });
                if (lastIdx !== -1) {
                    s.goals.splice(lastIdx + 1, 0, newGoal);
                } else {
                    s.goals.push(newGoal);
                }
            });
            store.selectNode({ kind: 'goal', id: newId });
            ToastService.show(`Pasted goal "${newGoal.name}"`, 'success');
            return true;
        }

        if (nodeData.kind === 'group') {
            const srcGroup = Utils.deepClone(nodeData.payload.group);
            const srcGoals = Array.isArray(nodeData.payload.goals) ? Utils.deepClone(nodeData.payload.goals) : [];
            const newGroupId = Utils.makeId('grp');
            const baseName = (srcGroup.name || 'Step').replace(/\s*\(Copy\)$/i, '');
            const newGroup: PriorityGroup = {
                ...srcGroup,
                id: newGroupId,
                name: `${baseName} (Copy)`
            };

            const clonedGoals: GoalItem[] = srcGoals.map(g => ({
                ...g,
                id: Utils.makeId('goal'),
                groupId: newGroupId
            }));

            store.mutate(s => {
                let insertIdx = s.groups.length;
                if (sel?.kind === 'group') {
                    const idx = s.groups.findIndex(g => g.id === sel.id);
                    if (idx !== -1) insertIdx = idx + 1;
                } else if (sel?.kind === 'goal') {
                    const selGoal = s.goals.find(g => g.id === sel.id);
                    const idx = selGoal ? s.groups.findIndex(g => g.id === selGoal.groupId) : -1;
                    if (idx !== -1) insertIdx = idx + 1;
                }
                s.groups.splice(insertIdx, 0, newGroup);
                clonedGoals.forEach(g => s.goals.push(g));
            });
            store.selectNode({ kind: 'group', id: newGroupId });
            ToastService.show(`Pasted step "${newGroup.name}"`, 'success');
            return true;
        }

        if (nodeData.kind === 'expense') {
            const src = Utils.deepClone(nodeData.payload);
            const newId = Utils.makeId('exp');
            const baseName = (src.name || 'Bill').replace(/\s*\(Copy\)$/i, '');
            const newExp: ExpenseItem = {
                ...src,
                id: newId,
                name: `${baseName} (Copy)`
            };
            store.mutate(s => {
                if (sel?.kind === 'expense') {
                    const idx = s.expenses.findIndex(e => e.id === sel.id);
                    if (idx !== -1) {
                        s.expenses.splice(idx + 1, 0, newExp);
                        return;
                    }
                }
                s.expenses.push(newExp);
            });
            store.selectNode({ kind: 'expense', id: newId });
            ToastService.show(`Pasted bill "${newExp.name}"`, 'success');
            return true;
        }

        return false;
    },

    async duplicateNode(store: BudgetStore, nodeRef: SelectedNode | null = null): Promise<boolean> {
        const target = nodeRef || store.getSelectedNode();
        if (!target) {
            ToastService.show('Select a goal, priority step, or bill first to duplicate', 'info');
            return false;
        }
        const serialized = this._serializeNodeFromStore(store, target);
        if (!serialized) return false;
        const prevClip = this._inMemoryNode;
        const prevText = await TauriBridge.readClipboardText();
        this._inMemoryNode = serialized;
        await TauriBridge.writeClipboardText(JSON.stringify(serialized));
        const ok = await this.pasteNode(store);
        this._inMemoryNode = prevClip || serialized;
        if (prevText && !this._parseNodePayload(prevText)) {
            await TauriBridge.writeClipboardText(prevText);
        }
        return ok;
    },

    async handleMenuCopy(store: BudgetStore): Promise<void> {
        const active = document.activeElement;
        if (isEditableElement(active)) {
            const selected = getInputSelectedText(active);
            if (selected) {
                await TauriBridge.writeClipboardText(selected);
                return;
            }
            if (store.getSelectedNode()) {
                await this.copyNode(store);
                return;
            }
            if (active.value) {
                await TauriBridge.writeClipboardText(active.value);
            }
            return;
        }
        const pageSel = window.getSelection ? (window.getSelection()?.toString() || '') : '';
        if (pageSel) {
            await TauriBridge.writeClipboardText(pageSel);
            return;
        }
        await this.copyNode(store);
    },

    async handleMenuCut(store: BudgetStore): Promise<void> {
        const active = document.activeElement;
        if (isEditableElement(active)) {
            if (active instanceof HTMLInputElement && active.type === 'number') {
                if (active.value) {
                    await TauriBridge.writeClipboardText(active.value);
                    setNativeInputValue(active, '');
                }
                return;
            }
            const start = active.selectionStart ?? 0;
            const end = active.selectionEnd ?? 0;
            if (end > start) {
                const selected = active.value.slice(start, end);
                await TauriBridge.writeClipboardText(selected);
                const next = active.value.slice(0, start) + active.value.slice(end);
                setNativeInputValue(active, next);
                try {
                    active.setSelectionRange(start, start);
                } catch {
                    // Ignore
                }
            }
            return;
        }
        await this.cutNode(store);
    },

    async handleMenuPaste(store: BudgetStore): Promise<void> {
        const active = document.activeElement;
        const text = await TauriBridge.readClipboardText();
        const parsedNode = this._parseNodePayload(text);

        if (isEditableElement(active) && !parsedNode) {
            if (!text) return;
            if (active instanceof HTMLInputElement && active.type === 'number') {
                const cleaned = text.replace(/[$,\s]/g, '');
                if (cleaned && !Number.isNaN(Number(cleaned))) {
                    setNativeInputValue(active, cleaned);
                }
                return;
            }
            const start = active.selectionStart ?? active.value.length;
            const end = active.selectionEnd ?? active.value.length;
            const next = active.value.slice(0, start) + text + active.value.slice(end);
            setNativeInputValue(active, next);
            const caret = start + text.length;
            try {
                active.setSelectionRange(caret, caret);
            } catch {
                // Ignore
            }
            return;
        }

        await this.pasteNode(store);
    }
};
