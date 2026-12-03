import { useEffect, useRef, useState } from 'react';
import type { BudgetStore } from '../store';
import type { BudgetState, DropPreview } from '../types';

interface ActiveDrag {
    kind: 'goal' | 'group';
    id: string;
    view: 'roadmap' | 'list';
}

function isSamePreview(a: DropPreview | null, b: DropPreview | null): boolean {
    if (!a || !b) return false;
    return a.kind === b.kind &&
        a.draggedId === b.draggedId &&
        a.view === b.view &&
        a.showPreview === b.showPreview &&
        a.targetGroupId === b.targetGroupId &&
        a.targetGoalId === b.targetGoalId &&
        a.position === b.position &&
        a.newStepNumber === b.newStepNumber;
}

function computePreview(
    activeDrag: ActiveDrag,
    currentPreview: DropPreview | null,
    state: BudgetState,
    clientX: number,
    clientY: number
): DropPreview | null {
    const { kind, id: draggedId, view } = activeDrag;
    const scopeEl = view === 'roadmap'
        ? document.getElementById('nodes-container')
        : document.getElementById('goals-list-container');
    if (!scopeEl) return null;

    if (kind === 'goal') {
        const existingPreviewEl = scopeEl.querySelector('[data-key="road-goal-drop-preview"], [data-key="list-goal-drop-preview"]');
        if (existingPreviewEl && currentPreview && currentPreview.showPreview) {
            const pr = existingPreviewEl.getBoundingClientRect();
            if (clientX >= pr.left - 8 && clientX <= pr.right + 8 && clientY >= pr.top - 6 && clientY <= pr.bottom + 6) {
                return currentPreview;
            }
        }

        const groupEls = Array.from(scopeEl.querySelectorAll<HTMLElement>('[data-group-dropzone]'));
        if (groupEls.length === 0) return null;

        let matchedGroupEl: HTMLElement | null = null;
        let bestDist = Infinity;
        groupEls.forEach(el => {
            const r = el.getBoundingClientRect();
            const pad = view === 'roadmap' ? 28 : 16;
            if (clientX >= r.left - pad && clientX <= r.right + pad && clientY >= r.top - pad && clientY <= r.bottom + pad) {
                const cx = (r.left + r.right) / 2;
                const cy = (r.top + r.bottom) / 2;
                const d = Math.hypot(clientX - cx, clientY - cy);
                if (d < bestDist) {
                    bestDist = d;
                    matchedGroupEl = el;
                }
            }
        });

        if (!matchedGroupEl) {
            return { kind: 'goal', draggedId, view, showPreview: false, targetGroupId: null };
        }

        const targetGroupId = (matchedGroupEl as HTMLElement).dataset.groupDropzone || null;
        const cardEls = Array.from((matchedGroupEl as HTMLElement).querySelectorAll<HTMLElement>('[data-goal-card]'))
            .filter(el => el.dataset.goalCard !== draggedId);

        let targetGoalId: string | null = null;
        let position: 'before' | 'after' | 'end' = 'end';

        for (let i = 0; i < cardEls.length; i++) {
            const r = cardEls[i].getBoundingClientRect();
            const midY = (r.top + r.bottom) / 2;
            if (clientY < midY) {
                targetGoalId = cardEls[i].dataset.goalCard || null;
                position = 'before';
                break;
            }
        }

        if (!targetGoalId && cardEls.length > 0) {
            targetGoalId = cardEls[cardEls.length - 1].dataset.goalCard || null;
            position = 'after';
        }

        const draggedGoalObj = state.goals.find(g => g.id === draggedId);
        let isNoOp = false;
        if (draggedGoalObj && targetGroupId && draggedGoalObj.groupId === targetGroupId) {
            const groupGoals = state.goals.filter(g => g.groupId === targetGroupId);
            const currentIdx = groupGoals.findIndex(g => g.id === draggedId);
            if (groupGoals.length === 1) {
                isNoOp = true;
            } else if (position === 'before' && targetGoalId) {
                const tIdx = groupGoals.findIndex(g => g.id === targetGoalId);
                if (tIdx === currentIdx + 1) isNoOp = true;
            } else if (position === 'after' && targetGoalId) {
                const tIdx = groupGoals.findIndex(g => g.id === targetGoalId);
                if (tIdx === currentIdx - 1) isNoOp = true;
            }
        }

        return {
            kind: 'goal',
            draggedId,
            view,
            showPreview: !isNoOp,
            targetGroupId,
            targetGoalId,
            position
        };
    }

    if (kind === 'group') {
        const groupEls = Array.from(scopeEl.querySelectorAll<HTMLElement>('[data-group-dropzone]'));
        const draggedIdx = state.groups.findIndex(g => g.id === draggedId);
        if (draggedIdx === -1 || groupEls.length <= 1) return null;

        let targetGroupId: string | null = null;
        let position: 'before' | 'after' = 'before';
        let newStepNumber = draggedIdx + 1;

        for (let i = 0; i < groupEls.length; i++) {
            const gId = groupEls[i].dataset.groupDropzone || '';
            if (gId === draggedId) continue;
            const r = groupEls[i].getBoundingClientRect();
            const mid = view === 'roadmap' ? (r.left + r.right) / 2 : (r.top + r.bottom) / 2;
            const pointer = view === 'roadmap' ? clientX : clientY;

            if (pointer < mid) {
                targetGroupId = gId;
                position = 'before';
                newStepNumber = i > draggedIdx ? i : i + 1;
                break;
            }
        }

        if (!targetGroupId) {
            const nonDragged = groupEls.filter(el => el.dataset.groupDropzone !== draggedId);
            const lastEl = nonDragged[nonDragged.length - 1];
            targetGroupId = lastEl?.dataset.groupDropzone || null;
            position = 'after';
            newStepNumber = state.groups.length;
        }

        const isNoOp = newStepNumber === draggedIdx + 1;
        return {
            kind: 'group',
            draggedId,
            view,
            showPreview: !isNoOp,
            targetGroupId,
            position,
            newStepNumber
        };
    }

    return null;
}

export function useDragDrop(store: BudgetStore): DropPreview | null {
    const [dropPreview, setDropPreview] = useState<DropPreview | null>(null);
    const activeDragRef = useRef<ActiveDrag | null>(null);
    const previewRef = useRef<DropPreview | null>(null);
    const pointerRef = useRef({ x: 0, y: 0 });
    const edgeScrollRafRef = useRef<number | null>(null);

    useEffect(() => {
        const stopEdgeScroll = () => {
            if (edgeScrollRafRef.current !== null) {
                cancelAnimationFrame(edgeScrollRafRef.current);
                edgeScrollRafRef.current = null;
            }
        };

        const startEdgeScroll = () => {
            const step = () => {
                const drag = activeDragRef.current;
                if (!drag) return;
                const { x, y } = pointerRef.current;
                if (drag.view === 'roadmap') {
                    const wrapper = document.getElementById('node-canvas-wrapper');
                    if (wrapper) {
                        const rect = wrapper.getBoundingClientRect();
                        const edge = 70;
                        if (x > rect.left && x < rect.left + edge) wrapper.scrollLeft -= 10;
                        else if (x < rect.right && x > rect.right - edge) wrapper.scrollLeft += 10;
                    }
                } else {
                    const edge = 70;
                    if (y > 0 && y < edge) window.scrollBy(0, -10);
                    else if (y > window.innerHeight - edge) window.scrollBy(0, 10);
                }
                edgeScrollRafRef.current = requestAnimationFrame(step);
            };
            edgeScrollRafRef.current = requestAnimationFrame(step);
        };

        const cleanup = () => {
            activeDragRef.current = null;
            previewRef.current = null;
            stopEdgeScroll();
            setDropPreview(null);
        };

        // Temporarily suspend draggable on ancestors when pressing interactive controls
        const onPointerDown = (e: PointerEvent) => {
            const target = e.target as HTMLElement | null;
            const control = target?.closest('input, select, textarea, button, label');
            if (!control) return;
            const draggables: HTMLElement[] = [];
            let curr = control.parentElement;
            while (curr) {
                if (curr.getAttribute('draggable') === 'true') {
                    curr.setAttribute('draggable', 'false');
                    curr.dataset.dragSuspended = 'true';
                    draggables.push(curr);
                }
                curr = curr.parentElement;
            }
            if (draggables.length > 0) {
                const restore = () => {
                    draggables.forEach(el => {
                        el.setAttribute('draggable', 'true');
                        delete el.dataset.dragSuspended;
                    });
                    window.removeEventListener('pointerup', restore);
                    window.removeEventListener('pointercancel', restore);
                };
                window.addEventListener('pointerup', restore);
                window.addEventListener('pointercancel', restore);
            }
        };

        const onDragStart = (e: DragEvent) => {
            const target = e.target as HTMLElement | null;
            if (!target) return;
            if (target.closest('input, select, textarea, button, label')) {
                e.preventDefault();
                return;
            }

            const goalEl = target.closest<HTMLElement>('[data-goal-card]');
            const groupHandleEl = target.closest<HTMLElement>('[data-group-handle]');

            if (goalEl?.dataset.goalCard) {
                const goalId = goalEl.dataset.goalCard;
                const view: 'roadmap' | 'list' = goalEl.closest('#node-canvas-wrapper') ? 'roadmap' : 'list';
                activeDragRef.current = { kind: 'goal', id: goalId, view };
                const initial: DropPreview = { kind: 'goal', draggedId: goalId, view, showPreview: false };
                previewRef.current = initial;
                if (e.dataTransfer) {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', goalId);
                }
                startEdgeScroll();
                setTimeout(() => setDropPreview(previewRef.current), 0);
                return;
            }

            if (groupHandleEl?.dataset.groupHandle) {
                const groupId = groupHandleEl.dataset.groupHandle;
                const view: 'roadmap' | 'list' = groupHandleEl.closest('#node-canvas-wrapper') ? 'roadmap' : 'list';
                activeDragRef.current = { kind: 'group', id: groupId, view };
                const initial: DropPreview = { kind: 'group', draggedId: groupId, view, showPreview: false };
                previewRef.current = initial;
                if (e.dataTransfer) {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', groupId);
                }
                startEdgeScroll();
                setTimeout(() => setDropPreview(previewRef.current), 0);
            }
        };

        const onDragOver = (e: DragEvent) => {
            if (!activeDragRef.current) return;
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';

            pointerRef.current = { x: e.clientX, y: e.clientY };
            const nextPreview = computePreview(activeDragRef.current, previewRef.current, store.state, e.clientX, e.clientY);

            if (nextPreview && !isSamePreview(previewRef.current, nextPreview)) {
                previewRef.current = nextPreview;
                setDropPreview(nextPreview);
            }
        };

        const onDrop = (e: DragEvent) => {
            if (!activeDragRef.current) return;
            e.preventDefault();
            const preview = previewRef.current;
            cleanup();

            if (!preview || !preview.showPreview || !preview.targetGroupId) return;

            if (preview.kind === 'goal') {
                store.mutate(s => {
                    const fromIdx = s.goals.findIndex(g => g.id === preview.draggedId);
                    if (fromIdx === -1) return;
                    const [movedGoal] = s.goals.splice(fromIdx, 1);
                    movedGoal.groupId = preview.targetGroupId!;

                    if (preview.targetGoalId) {
                        const targetIdx = s.goals.findIndex(g => g.id === preview.targetGoalId);
                        if (targetIdx !== -1) {
                            const insertIdx = preview.position === 'after' ? targetIdx + 1 : targetIdx;
                            s.goals.splice(insertIdx, 0, movedGoal);
                            return;
                        }
                    }

                    let lastIdxInGroup = -1;
                    s.goals.forEach((g, idx) => {
                        if (g.groupId === preview.targetGroupId) lastIdxInGroup = idx;
                    });
                    if (lastIdxInGroup !== -1) {
                        s.goals.splice(lastIdxInGroup + 1, 0, movedGoal);
                    } else {
                        s.goals.push(movedGoal);
                    }
                });
            } else if (preview.kind === 'group') {
                store.mutate(s => {
                    const fromIdx = s.groups.findIndex(g => g.id === preview.draggedId);
                    const targetIdx = s.groups.findIndex(g => g.id === preview.targetGroupId);
                    if (fromIdx === -1 || targetIdx === -1 || fromIdx === targetIdx) return;

                    const [movedGroup] = s.groups.splice(fromIdx, 1);
                    const newTargetIdx = s.groups.findIndex(g => g.id === preview.targetGroupId);
                    const insertIdx = preview.position === 'after' ? newTargetIdx + 1 : newTargetIdx;
                    s.groups.splice(insertIdx, 0, movedGroup);
                });
            }
        };

        const onDragEnd = () => {
            if (activeDragRef.current) cleanup();
        };

        document.addEventListener('pointerdown', onPointerDown, true);
        document.addEventListener('dragstart', onDragStart);
        document.addEventListener('dragover', onDragOver);
        document.addEventListener('drop', onDrop);
        document.addEventListener('dragend', onDragEnd);

        return () => {
            stopEdgeScroll();
            document.removeEventListener('pointerdown', onPointerDown, true);
            document.removeEventListener('dragstart', onDragStart);
            document.removeEventListener('dragover', onDragOver);
            document.removeEventListener('drop', onDrop);
            document.removeEventListener('dragend', onDragEnd);
        };
    }, [store]);

    return dropPreview;
}
