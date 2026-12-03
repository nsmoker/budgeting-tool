import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { TauriBridge } from '../services/tauriBridge';
import type {
    BudgetState,
    ComputedGoal,
    ComputedGroup,
    DropPreview,
    EffectiveTheme,
    ExpenseItem,
    GoalItem,
    SelectedNode,
    SimulationMetrics
} from '../types';
import { Utils } from '../utils';
import { NumberInput } from './NumberInput';

interface RoadmapCanvasProps {
    state: BudgetState;
    metrics: SimulationMetrics;
    dropPreview: DropPreview | null;
    selectedNode: SelectedNode | null;
    effectiveTheme: EffectiveTheme;
    syncVersion: number;
    onSelectNode: (node: SelectedNode | null) => void;
    onContextMenuNode: (e: React.MouseEvent, node: SelectedNode) => void;
    onZoomChange: (nextZoom: number) => void;
    onToggleCoreExpenses: () => void;
    onAddExpense: () => void;
    onAddDebtExpense: () => void;
    onUpdateExpense: <K extends keyof ExpenseItem>(id: string, field: K, value: ExpenseItem[K]) => void;
    onRemoveExpense: (id: string) => void;
    onAddGroup: () => void;
    onUpdateGroupName: (id: string, name: string) => void;
    onMoveGroup: (index: number, dir: -1 | 1) => void;
    onRemoveGroup: (id: string) => void;
    onDistributeStepEvenly: (groupId: string) => void;
    onAddGoalToGroup: (groupId: string) => void;
    onUpdateGoal: <K extends keyof GoalItem>(id: string, field: K, value: GoalItem[K]) => void;
    onRemoveGoal: (id: string) => void;
    onCopyNode: (node: SelectedNode) => void;
}

export const RoadmapCanvas: React.FC<RoadmapCanvasProps> = ({
    state,
    metrics: m,
    dropPreview,
    selectedNode,
    effectiveTheme,
    syncVersion,
    onSelectNode,
    onContextMenuNode,
    onZoomChange,
    onToggleCoreExpenses,
    onAddExpense,
    onAddDebtExpense,
    onUpdateExpense,
    onRemoveExpense,
    onAddGroup,
    onUpdateGroupName,
    onMoveGroup,
    onRemoveGroup,
    onDistributeStepEvenly,
    onAddGoalToGroup,
    onUpdateGoal,
    onRemoveGoal,
    onCopyNode
}) => {
    const wrapperRef = useRef<HTMLDivElement | null>(null);
    const stageRef = useRef<HTMLDivElement | null>(null);
    const nodesContainerRef = useRef<HTMLDivElement | null>(null);
    const svgRef = useRef<SVGSVGElement | null>(null);
    const zoomRef = useRef(state.canvasZoom);
    zoomRef.current = state.canvasZoom;
    const scaleFactorRef = useRef<number>(
        typeof window !== 'undefined' && window.devicePixelRatio ? window.devicePixelRatio : 1
    );

    const renderWires = useCallback(() => {
        const svg = svgRef.current;
        const stage = stageRef.current;
        const nodesContainer = nodesContainerRef.current;
        if (!svg || !stage || !nodesContainer) return;

        const z = Math.min(1.6, Math.max(0.55, Number(stage.dataset.currentZoom) || zoomRef.current || 1));
        const dpr = scaleFactorRef.current || (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1;
        const effectiveScale = dpr * z;

        // Measure in viewport CSS pixels and convert into stage-local unzoomed coordinates.
        // This is invariant across WebKit/Chromium CSS `zoom` and preserves subpixel precision
        // under fractional OS scaling factors (1.25x, 1.5x, 1.75x) and Retina (2x/3x).
        const stageRect = stage.getBoundingClientRect();
        const nodesRect = nodesContainer.getBoundingClientRect();
        if (stageRect.width <= 0 || stageRect.height <= 0) return;

        const width = Utils.snapToDevicePixel(stageRect.width / z, effectiveScale);
        const height = Utils.snapToDevicePixel(stageRect.height / z, effectiveScale);
        svg.setAttribute('width', String(width));
        svg.setAttribute('height', String(height));
        svg.setAttribute('viewBox', `0 0 ${width} ${height}`);

        const levelY = Utils.snapToDevicePixel(
            (nodesRect.top - stageRect.top + nodesRect.height / 2) / z,
            effectiveScale
        );

        const getCardEdges = (el: HTMLElement | null) => {
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return {
                left: Utils.snapToDevicePixel((r.left - stageRect.left) / z, effectiveScale),
                right: Utils.snapToDevicePixel((r.right - stageRect.left) / z, effectiveScale)
            };
        };

        const isDark = effectiveTheme === 'dark';
        const primaryStroke = isDark ? '#818cf8' : '#4f46e5';
        const cascadeStroke = isDark ? '#34d399' : '#059669';
        const dotBorderStroke = isDark ? '#0f172a' : '#ffffff';
        const strokeWidth = Math.max(1 / effectiveScale, Utils.snapToDevicePixel(2.5, effectiveScale));

        const defs = `
            <defs>
                <marker id="arrow-primary" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto" markerUnits="userSpaceOnUse">
                    <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="${primaryStroke}" />
                </marker>
                <marker id="arrow-cascade" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto" markerUnits="userSpaceOnUse">
                    <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="${cascadeStroke}" />
                </marker>
            </defs>
        `;

        const yStr = String(levelY);
        const renderConnector = (startX: number, endX: number, strokeColor: string, markerId: string) => {
            if (endX - startX < 16) return '';
            const lineEndX = Utils.snapToDevicePixel(endX - 6, effectiveScale);
            return `
                <path d="M ${startX} ${yStr} L ${lineEndX} ${yStr}" fill="none" stroke="${strokeColor}" stroke-width="${strokeWidth}" marker-end="url(#${markerId})" />
                <circle cx="${startX}" cy="${yStr}" r="5" fill="${strokeColor}" stroke="${dotBorderStroke}" stroke-width="2" />
                <circle cx="${endX}" cy="${yStr}" r="5" fill="${strokeColor}" stroke="${dotBorderStroke}" stroke-width="2" />
            `;
        };

        const coreEdges = getCardEdges(document.getElementById('core-base-node'));
        const stepElements = Array.from(
            nodesContainer.querySelectorAll<HTMLElement>('[id^="node-group-"], [data-key="road-step-drop-preview"]')
        );
        const groupEdges = stepElements.map(el => getCardEdges(el));

        let paths = '';
        if (coreEdges && groupEdges[0]) {
            paths += renderConnector(coreEdges.right, groupEdges[0].left, primaryStroke, 'arrow-primary');
        }
        for (let i = 0; i < groupEdges.length - 1; i++) {
            const curr = groupEdges[i];
            const next = groupEdges[i + 1];
            if (curr && next) {
                paths += renderConnector(curr.right, next.left, cascadeStroke, 'arrow-cascade');
            }
        }

        svg.innerHTML = defs + paths;
    }, [effectiveTheme]);

    const applyZoomTransform = useCallback((zoom: number, focalClientPoint: { x: number; y: number } | null = null) => {
        const wrapper = wrapperRef.current;
        const stage = stageRef.current;
        if (!stage) return;

        const prevZoom = Number(stage.dataset.currentZoom) || 1;
        const z = Math.min(1.6, Math.max(0.55, Number(zoom) || 1));

        let anchor: { focalX: number; focalY: number; stageX: number; stageY: number } | null = null;
        if (wrapper && Math.abs(prevZoom - z) > 1e-4) {
            const wrapperRect = wrapper.getBoundingClientRect();
            const stageRect = stage.getBoundingClientRect();
            const useFocal = focalClientPoint
                && focalClientPoint.x >= wrapperRect.left && focalClientPoint.x <= wrapperRect.right
                && focalClientPoint.y >= wrapperRect.top && focalClientPoint.y <= wrapperRect.bottom;
            const focalX = useFocal ? focalClientPoint.x : (wrapperRect.left + wrapperRect.width / 2);
            const focalY = useFocal ? focalClientPoint.y : (wrapperRect.top + wrapperRect.height / 2);
            anchor = {
                focalX,
                focalY,
                stageX: (focalX - stageRect.left) / prevZoom,
                stageY: (focalY - stageRect.top) / prevZoom
            };
        }

        // Use native CSS `zoom` rather than `transform: scale()` so WebKit/Chromium re-rasterizes
        // text, borders, and SVG vectors at `OS scaleFactor * zoom` physical device pixels.
        const isUnitZoom = Math.abs(z - 1) < 1e-4;
        stage.style.transform = '';
        (stage.style as CSSStyleDeclaration & { zoom?: string }).zoom = isUnitZoom ? '' : String(z);
        stage.dataset.currentZoom = String(z);

        if (wrapper && anchor) {
            const nextRect = stage.getBoundingClientRect();
            const nextFocalX = nextRect.left + anchor.stageX * z;
            const nextFocalY = nextRect.top + anchor.stageY * z;
            wrapper.scrollLeft = Math.max(0, wrapper.scrollLeft + (nextFocalX - anchor.focalX));
            wrapper.scrollTop = Math.max(0, wrapper.scrollTop + (nextFocalY - anchor.focalY));
        }
    }, []);

    // Sync zoom & wires after layout changes (zoom must apply before measuring card edges!)
    useLayoutEffect(() => {
        const raf = requestAnimationFrame(() => {
            applyZoomTransform(state.canvasZoom);
            renderWires();
        });
        return () => cancelAnimationFrame(raf);
    }, [state, dropPreview, effectiveTheme, renderWires, applyZoomTransform]);

    // Observe container resize, OS scaleFactor changes (Tauri + recursive DPR matchMedia), & font load
    useEffect(() => {
        const wrapperEl = wrapperRef.current;
        const nodesEl = nodesContainerRef.current;
        const stageEl = stageRef.current;
        let disposed = false;

        const schedule = () => {
            requestAnimationFrame(() => {
                if (disposed) return;
                applyZoomTransform(zoomRef.current);
                renderWires();
            });
        };

        // Initialize OS scale factor from Tauri window API (falls back to window.devicePixelRatio)
        void TauriBridge.getScaleFactor().then((factor) => {
            if (disposed) return;
            scaleFactorRef.current = factor;
            schedule();
        });

        // Subscribe to Tauri native monitor scale-factor changes (moving between Retina & standard displays)
        let unlistenScale: (() => void) | null = null;
        void TauriBridge.onScaleChanged((factor) => {
            if (disposed) return;
            scaleFactorRef.current = factor;
            schedule();
        }).then((fn) => {
            if (disposed) fn();
            else unlistenScale = fn;
        });

        // Recursively re-register matchMedia DPR listener so every scale transition is caught
        let cleanupDpr: (() => void) | null = null;
        const watchDpr = () => {
            if (disposed || typeof window === 'undefined' || !window.matchMedia) return;
            const currentDpr = window.devicePixelRatio || 1;
            const mq = window.matchMedia(`(resolution: ${currentDpr}dppx)`);
            const onChange = () => {
                scaleFactorRef.current = window.devicePixelRatio || 1;
                schedule();
                cleanupDpr?.();
                watchDpr();
            };
            mq.addEventListener?.('change', onChange);
            cleanupDpr = () => mq.removeEventListener?.('change', onChange);
        };
        watchDpr();

        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
        if (ro) {
            if (wrapperEl) ro.observe(wrapperEl);
            if (nodesEl) ro.observe(nodesEl);
            if (stageEl) ro.observe(stageEl);
        }
        window.addEventListener('resize', schedule);
        if (document.fonts && document.fonts.ready) {
            void document.fonts.ready.then(schedule);
        }

        return () => {
            disposed = true;
            ro?.disconnect();
            window.removeEventListener('resize', schedule);
            unlistenScale?.();
            cleanupDpr?.();
        };
    }, [renderWires, applyZoomTransform]);

    // Trackpad pinch-to-zoom, Safari gesture, touch pinch, and drag-blank-canvas pan
    useEffect(() => {
        const wrapper = wrapperRef.current;
        if (!wrapper) return;

        const setZoom = (rawZoom: number, focal: { x: number; y: number } | null = null) => {
            const nextZoom = Math.round(Math.min(1.6, Math.max(0.55, rawZoom)) * 100) / 100;
            zoomRef.current = nextZoom;
            applyZoomTransform(nextZoom, focal);
            renderWires();
            onZoomChange(nextZoom);
        };

        let panState: { startX: number; startY: number; scrollLeft: number; scrollTop: number } | null = null;
        const onPointerDown = (e: PointerEvent) => {
            if (e.button !== 0) return;
            const target = e.target as HTMLElement | null;
            if (target?.closest('#core-base-node, [data-group-dropzone], button, input, select, textarea')) return;
            panState = {
                startX: e.clientX,
                startY: e.clientY,
                scrollLeft: wrapper.scrollLeft,
                scrollTop: wrapper.scrollTop
            };
            wrapper.classList.add('cursor-grabbing');
        };
        const onPointerMove = (e: PointerEvent) => {
            if (!panState) return;
            wrapper.scrollLeft = panState.scrollLeft - (e.clientX - panState.startX);
            wrapper.scrollTop = panState.scrollTop - (e.clientY - panState.startY);
        };
        const stopPan = () => {
            if (!panState) return;
            panState = null;
            wrapper.classList.remove('cursor-grabbing');
        };

        const onWheel = (e: WheelEvent) => {
            if (e.ctrlKey || e.metaKey) {
                e.preventDefault();
                const delta = e.deltaY < 0 ? 0.07 : -0.07;
                setZoom(zoomRef.current + delta, { x: e.clientX, y: e.clientY });
            }
        };

        let gestureBaseZoom = 1;
        const onGestureStart = (e: Event) => {
            e.preventDefault();
            gestureBaseZoom = zoomRef.current;
        };
        const onGestureChange = (e: Event) => {
            e.preventDefault();
            const ge = e as unknown as { scale?: number; clientX?: number; clientY?: number };
            if (typeof ge.scale === 'number' && ge.scale > 0) {
                setZoom(gestureBaseZoom * ge.scale, ge.clientX !== undefined && ge.clientY !== undefined ? { x: ge.clientX, y: ge.clientY } : null);
            }
        };
        const onGestureEnd = (e: Event) => e.preventDefault();

        let initialPinchDist: number | null = null;
        let initialZoom = 1;
        const getTouchDistance = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
        const getTouchMidpoint = (t: TouchList) => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });

        const onTouchStart = (e: TouchEvent) => {
            if (e.touches.length === 2) {
                initialPinchDist = getTouchDistance(e.touches);
                initialZoom = zoomRef.current;
            }
        };
        const onTouchMove = (e: TouchEvent) => {
            if (e.touches.length === 2 && initialPinchDist) {
                e.preventDefault();
                setZoom(initialZoom * (getTouchDistance(e.touches) / initialPinchDist), getTouchMidpoint(e.touches));
            }
        };
        const onTouchEnd = () => { initialPinchDist = null; };

        wrapper.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', stopPan);
        window.addEventListener('pointercancel', stopPan);
        document.addEventListener('wheel', onWheel, { passive: false });
        document.addEventListener('gesturestart', onGestureStart, { passive: false });
        document.addEventListener('gesturechange', onGestureChange, { passive: false });
        document.addEventListener('gestureend', onGestureEnd, { passive: false });
        document.addEventListener('touchstart', onTouchStart, { passive: true });
        document.addEventListener('touchmove', onTouchMove, { passive: false });
        document.addEventListener('touchend', onTouchEnd, { passive: true });

        return () => {
            wrapper.removeEventListener('pointerdown', onPointerDown);
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', stopPan);
            window.removeEventListener('pointercancel', stopPan);
            document.removeEventListener('wheel', onWheel);
            document.removeEventListener('gesturestart', onGestureStart);
            document.removeEventListener('gesturechange', onGestureChange);
            document.removeEventListener('gestureend', onGestureEnd);
            document.removeEventListener('touchstart', onTouchStart);
            document.removeEventListener('touchmove', onTouchMove);
            document.removeEventListener('touchend', onTouchEnd);
        };
    }, [applyZoomTransform, renderWires, onZoomChange]);

    const activePreview = (dropPreview && dropPreview.view === 'roadmap') ? dropPreview : null;
    const isGoalDrag = activePreview?.kind === 'goal';
    const isGroupDrag = activePreview?.kind === 'group';
    const draggedGoal = isGoalDrag ? m.computedGoals.find(g => g.id === activePreview?.draggedId) ?? null : null;
    const draggedGroup = isGroupDrag ? m.computedGroups.find(g => g.id === activePreview?.draggedId) ?? null : null;

    const lastGroup = m.computedGroups[m.computedGroups.length - 1];
    const allDone = m.computedGroups.length > 0 && m.computedGroups.every(g => g.isGroupCompleted);
    const coreExpanded = state.ui?.coreExpensesExpanded !== false;

    const renderRoadmapGoalDropPreview = (goal: ComputedGoal) => (
        <div
            data-key="road-goal-drop-preview"
            className="drop-preview-card pointer-events-none rounded-xl border-2 border-dashed border-indigo-500 bg-indigo-500/15 px-3 py-2.5 text-xs text-indigo-800 dark:text-indigo-200 flex items-center justify-between gap-2"
        >
            <span className="font-bold truncate">
                <i className="ph-bold ph-arrow-down mr-1" />Drop &quot;{goal.name}&quot;
            </span>
            <span className="font-mono font-bold shrink-0">{Utils.formatCurrency(goal.allocation)}/mo</span>
        </div>
    );

    const renderRoadmapStepDropPreview = (group: ComputedGroup, newStepNumber: number) => (
        <div
            data-key="road-step-drop-preview"
            className="drop-preview-card pointer-events-none w-64 shrink-0 rounded-2xl border-2 border-dashed border-indigo-500 bg-indigo-500/10 dark:bg-indigo-500/15 p-4 flex flex-col items-center justify-center text-center gap-2"
        >
            <span className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-mono text-xs font-bold">
                New Step {newStepNumber}
            </span>
            <div className="text-xs font-bold text-indigo-900 dark:text-indigo-100">Move &quot;{group.name}&quot; here</div>
        </div>
    );

    return (
        <section id="roadmap-section" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <i className="ph-duotone ph-path text-indigo-600 dark:text-indigo-400 text-lg" />
                    Roadmap
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                    {/* Headline Cashflow Pill (Shows Exact Negative Deficit When In The Red!) */}
                    {m.isDeficit ? (
                        <div className="text-xs font-medium px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-500/50 text-rose-900 dark:text-rose-200 shadow-sm">
                            <i className="ph-bold ph-warning-circle text-rose-600 dark:text-rose-400 mr-1" />
                            Cashflow Deficit:{' '}
                            <strong className="font-mono text-rose-700 dark:text-rose-300">{Utils.formatCurrency(m.netCashflow)}/mo</strong>
                            <span className="mx-1.5 text-rose-400">•</span>
                            <span>Short by {Utils.formatCurrency(m.deficitAmount)}/mo</span>
                        </div>
                    ) : (
                        <div className="text-xs font-medium px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 shadow-sm">
                            Leftover Cashflow:{' '}
                            <strong className="font-mono text-emerald-700 dark:text-emerald-400">{Utils.formatCurrency(m.netCashflow)}/mo</strong>
                            <span className="mx-1.5 text-slate-400">•</span>
                            {allDone ? (
                                <span className="text-emerald-600 dark:text-emerald-400 font-bold">All Goals Complete!</span>
                            ) : lastGroup && lastGroup.stageProjectedDate !== 'Needs adjustment' && lastGroup.stageProjectedDate !== 'No goals yet' ? (
                                <>All Goals Done: <strong className="text-indigo-700 dark:text-indigo-300">{lastGroup.stageProjectedDate}</strong></>
                            ) : (
                                'Adjust monthly payments to see finish date'
                            )}
                        </div>
                    )}

                    {/* Zoom Controls Pill */}
                    <div
                        className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-0.5 text-xs shadow-sm"
                        title="Drag blank canvas to pan, pinch to zoom, or use buttons"
                    >
                        <button
                            type="button"
                            onClick={() => onZoomChange(Math.round(Math.max(0.55, state.canvasZoom - 0.1) * 100) / 100)}
                            className="px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition"
                            title="Zoom Out (Cmd/Ctrl+-)"
                        >
                            <i className="ph-bold ph-minus" />
                        </button>
                        <button
                            type="button"
                            onClick={() => onZoomChange(1)}
                            className="px-2 py-1 font-mono text-[11px] text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition min-w-[46px] text-center"
                            title="Reset Zoom to 100% (Cmd/Ctrl+0)"
                        >
                            {Math.round(state.canvasZoom * 100)}%
                        </button>
                        <button
                            type="button"
                            onClick={() => onZoomChange(Math.round(Math.min(1.6, state.canvasZoom + 0.1) * 100) / 100)}
                            className="px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition"
                            title="Zoom In (Cmd/Ctrl+=)"
                        >
                            <i className="ph-bold ph-plus" />
                        </button>
                    </div>
                </div>
            </div>

            {/* Clean Horizontal Avalanche Flow Canvas (Crisp Retina & High-Resolution Rendering) */}
            <div
                id="node-canvas-wrapper"
                ref={wrapperRef}
                style={{ touchAction: 'pan-x pan-y' }}
                onClick={(e) => {
                    const target = e.target as HTMLElement;
                    if (!target.closest('[data-node-kind]')) {
                        onSelectNode(null);
                    }
                }}
                className="relative w-full h-[520px] xl:h-[580px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-950/90 overflow-auto shadow-lg dark:shadow-xl transition-colors"
            >
                <div id="canvas-zoom-spacer" className="min-w-full min-h-full w-max h-max flex">
                    <div id="canvas-stage" ref={stageRef} className="relative m-auto min-w-max p-6 flex items-center gap-14">
                        <svg
                            id="node-wires"
                            ref={svgRef}
                            shapeRendering="geometricPrecision"
                            className="absolute top-0 left-0 pointer-events-none z-30 overflow-visible"
                        />

                        <div id="nodes-container" ref={nodesContainerRef} className="relative z-20 flex items-center gap-14">
                            {/* Base Take-Home & Bills Node */}
                            <div
                                id="core-base-node"
                                className={`relative w-80 shrink-0 rounded-2xl border-2 ${m.isDeficit ? 'border-rose-400 dark:border-rose-500/70' : 'border-slate-300 dark:border-slate-700'} bg-white dark:bg-slate-900 shadow-xl p-4 space-y-3 transition-colors`}
                            >
                                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
                                    <div className="flex items-center gap-2">
                                        <div className={`w-8 h-8 rounded-xl ${m.isDeficit ? 'bg-rose-500/15 border-rose-500/30' : 'bg-emerald-500/15 border-emerald-500/30'} border flex items-center justify-center`}>
                                            <i className={`ph-bold ph-bank ${m.isDeficit ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'} text-base`} />
                                        </div>
                                        <div>
                                            <div className="text-xs font-bold text-slate-900 dark:text-white">Monthly Take-Home &amp; Bills</div>
                                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                {m.taxProfile.stateCode} • {state.income.filingStatus === 'married' ? 'Married' : 'Single'}
                                            </div>
                                        </div>
                                    </div>
                                    <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                        Start
                                    </span>
                                </div>

                                <div className="space-y-1.5 text-xs font-mono">
                                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                                        <span>Gross Pay:</span>
                                        <span className="text-slate-900 dark:text-white font-semibold">{Utils.formatCurrency(m.gross)}/mo</span>
                                    </div>
                                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                                        <span>Est. Taxes ({m.taxProfile.effectiveTaxRatePct.toFixed(0)}% avg):</span>
                                        <span className="text-rose-600 dark:text-rose-400">-{Utils.formatCurrency(m.baseTaxes)}/mo</span>
                                    </div>
                                    {m.basePretax > 0 && (
                                        <div className="flex justify-between text-slate-600 dark:text-slate-400">
                                            <span>Pre-Tax Deductions:</span>
                                            <span className="text-sky-600 dark:text-sky-400">-{Utils.formatCurrency(m.basePretax)}/mo</span>
                                        </div>
                                    )}
                                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                                        <span>Monthly Bills &amp; Debts:</span>
                                        <span className="text-rose-600 dark:text-rose-400">-{Utils.formatCurrency(m.totalExpenses)}/mo</span>
                                    </div>
                                </div>

                                {m.isDeficit ? (
                                    <div className="rounded-xl bg-rose-50 dark:bg-rose-950/45 border border-rose-300 dark:border-rose-500/50 px-3 py-2.5 flex items-center justify-between gap-2">
                                        <div>
                                            <div className="text-[10px] uppercase tracking-wider font-bold text-rose-800 dark:text-rose-300 flex items-center gap-1">
                                                <i className="ph-bold ph-warning" /> Monthly Deficit
                                            </div>
                                            <div className="text-[11px] text-rose-700/90 dark:text-rose-400/90">
                                                Short by {Utils.formatCurrency(m.deficitAmount)}/mo
                                            </div>
                                        </div>
                                        <div className="font-mono text-lg font-extrabold text-rose-700 dark:text-rose-300 shrink-0">
                                            {Utils.formatCurrency(m.netCashflow)}<span className="text-xs font-normal">/mo</span>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-300 dark:border-emerald-500/40 px-3 py-2.5 flex items-center justify-between gap-2">
                                        <div>
                                            <div className="text-[10px] uppercase tracking-wider font-bold text-emerald-800 dark:text-emerald-300">
                                                Leftover Cashflow
                                            </div>
                                            <div className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80">Flows into Step 1</div>
                                        </div>
                                        <div className="font-mono text-lg font-extrabold text-emerald-700 dark:text-emerald-300 shrink-0">
                                            {Utils.formatCurrency(m.netCashflow)}<span className="text-xs font-normal">/mo</span>
                                        </div>
                                    </div>
                                )}

                                {/* Collapsible Inline Bills Drawer */}
                                <div className="pt-1 border-t border-slate-200 dark:border-slate-800">
                                    <button
                                        type="button"
                                        onClick={onToggleCoreExpenses}
                                        className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white py-1 transition"
                                    >
                                        <span>Monthly Bills ({m.computedExpenses.length})</span>
                                        <i className={`ph-bold ${coreExpanded ? 'ph-caret-up' : 'ph-caret-down'}`} />
                                    </button>
                                    {coreExpanded && (
                                        <>
                                            <div className="mt-1.5 space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
                                                {m.computedExpenses.length === 0 ? (
                                                    <div className="text-[11px] text-slate-500 text-center py-2">No bills yet</div>
                                                ) : (
                                                    m.computedExpenses.map(exp => {
                                                        const isDebt = exp.type === 'debt';
                                                        const isSelected = selectedNode?.kind === 'expense' && selectedNode.id === exp.id;
                                                        return (
                                                            <div
                                                                key={exp.id}
                                                                data-node-kind="expense"
                                                                data-node-id={exp.id}
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    onSelectNode({ kind: 'expense', id: exp.id });
                                                                }}
                                                                onContextMenu={(e) => onContextMenuNode(e, { kind: 'expense', id: exp.id })}
                                                                className={`flex items-center gap-1.5 bg-slate-50 dark:bg-slate-950/90 border ${isDebt ? 'border-amber-300/80 dark:border-amber-500/30' : 'border-slate-200 dark:border-slate-800'} ${isSelected ? 'node-selected' : ''} rounded-lg px-2 py-1 text-xs`}
                                                            >
                                                                <span className="text-[11px] shrink-0" title={isDebt ? 'Compounding Debt Bill' : 'Recurring Monthly Bill'}>
                                                                    {isDebt ? '💳' : '🧾'}
                                                                </span>
                                                                <input
                                                                    type="text"
                                                                    value={exp.name}
                                                                    placeholder="Bill name"
                                                                    onChange={(e) => onUpdateExpense(exp.id, 'name', e.target.value)}
                                                                    className="flex-1 min-w-0 bg-transparent text-xs font-medium text-slate-800 dark:text-slate-200 focus:text-slate-950 dark:focus:text-white outline-none truncate"
                                                                />
                                                                <div className="relative w-24 shrink-0">
                                                                    <span className="absolute left-2 top-1 text-[11px] font-mono text-slate-400">$</span>
                                                                    <NumberInput
                                                                        value={exp.amount}
                                                                        syncVersion={syncVersion}
                                                                        onChange={(val) => onUpdateExpense(exp.id, 'amount', val)}
                                                                        className={`w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-indigo-500 rounded pl-5 pr-2 py-0.5 text-xs font-mono text-right ${isDebt ? 'text-amber-700 dark:text-amber-300' : 'text-rose-700 dark:text-rose-300'} outline-none`}
                                                                    />
                                                                </div>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => onRemoveExpense(exp.id)}
                                                                    className="text-slate-400 hover:text-rose-500 text-xs px-0.5 transition"
                                                                    title="Delete Bill"
                                                                >
                                                                    <i className="ph-bold ph-x" />
                                                                </button>
                                                            </div>
                                                        );
                                                    })
                                                )}
                                            </div>
                                            <div className="grid grid-cols-2 gap-1.5 mt-2">
                                                <button
                                                    type="button"
                                                    onClick={onAddExpense}
                                                    className="py-1 px-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition"
                                                >
                                                    + Add Bill
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={onAddDebtExpense}
                                                    className="py-1 px-2 rounded-lg bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 text-[11px] font-semibold text-amber-800 dark:text-amber-300 transition"
                                                >
                                                    + Debt Bill
                                                </button>
                                            </div>
                                        </>
                                    )}
                                </div>
                            </div>

                            {/* Priority Step Columns */}
                            {m.computedGroups.map((group, gIdx) => {
                                const isBeingDraggedGroup = dropPreview?.kind === 'group' && dropPreview.draggedId === group.id;
                                const showGroupPreviewBefore = Boolean(isGroupDrag && draggedGroup && activePreview?.showPreview && activePreview.targetGroupId === group.id && activePreview.position === 'before');
                                const showGroupPreviewAfter = Boolean(isGroupDrag && draggedGroup && activePreview?.showPreview && activePreview.targetGroupId === group.id && activePreview.position === 'after');
                                const isGoalTargetGroup = Boolean(isGoalDrag && draggedGoal && activePreview?.targetGroupId === group.id);
                                const isGroupSelected = selectedNode?.kind === 'group' && selectedNode.id === group.id;

                                const groupBorder = isGoalTargetGroup
                                    ? 'border-indigo-500 ring-2 ring-indigo-500/60 bg-indigo-50/70 dark:bg-indigo-950/30'
                                    : group.isGroupCompleted
                                        ? 'border-emerald-400 dark:border-emerald-500/60 bg-white/95 dark:bg-slate-900/95'
                                        : (group.stepIsDeficit || group.isOverAllocated)
                                            ? 'border-rose-400 dark:border-rose-500/60 bg-white/95 dark:bg-slate-900/95'
                                            : group.isUnderAllocated
                                                ? 'border-amber-400 dark:border-amber-500/60 bg-white/95 dark:bg-slate-900/95'
                                                : gIdx === 0
                                                    ? 'border-indigo-400 dark:border-indigo-500/60 bg-white/95 dark:bg-slate-900/95'
                                                    : 'border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95';

                                return (
                                    <React.Fragment key={group.id}>
                                        {showGroupPreviewBefore && draggedGroup && renderRoadmapStepDropPreview(draggedGroup, activePreview?.newStepNumber ?? gIdx + 1)}

                                        <div
                                            id={`node-group-${group.id}`}
                                            data-group-dropzone={group.id}
                                            data-node-kind="group"
                                            data-node-id={group.id}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onSelectNode({ kind: 'group', id: group.id });
                                            }}
                                            onContextMenu={(e) => onContextMenuNode(e, { kind: 'group', id: group.id })}
                                            className={`relative w-80 shrink-0 rounded-2xl border-2 ${groupBorder} ${isGroupSelected ? 'node-selected' : ''} ${isBeingDraggedGroup ? 'stage-stack-dragging' : ''} shadow-xl p-3.5 space-y-3 transition-all`}
                                        >
                                            {/* Step Handle Header */}
                                            <div
                                                data-group-handle={group.id}
                                                draggable
                                                className="flex items-center justify-between gap-1.5 pb-2.5 border-b border-slate-200 dark:border-slate-800"
                                            >
                                                <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                                    <span className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-indigo-500 shrink-0" title="Drag to reorder Priority Step">
                                                        <i className="ph-bold ph-dots-six-vertical text-base" />
                                                    </span>
                                                    <span className="px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-500/20 text-indigo-800 dark:text-indigo-300 font-mono text-[10px] font-bold shrink-0">
                                                        Step {gIdx + 1}
                                                    </span>
                                                    <input
                                                        type="text"
                                                        value={group.name}
                                                        placeholder="Step Name"
                                                        onChange={(e) => onUpdateGroupName(group.id, e.target.value)}
                                                        className="flex-1 min-w-0 bg-transparent border-b border-transparent focus:border-indigo-500 text-xs font-bold text-slate-900 dark:text-white outline-none truncate"
                                                    />
                                                </div>
                                                <div className="flex items-center gap-0.5 shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => onMoveGroup(gIdx, -1)}
                                                        disabled={gIdx === 0}
                                                        className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-20 text-xs"
                                                        title="Move Step Left"
                                                    >
                                                        <i className="ph-bold ph-arrow-left" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => onMoveGroup(gIdx, 1)}
                                                        disabled={gIdx === m.computedGroups.length - 1}
                                                        className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-20 text-xs"
                                                        title="Move Step Right"
                                                    >
                                                        <i className="ph-bold ph-arrow-right" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => onCopyNode({ kind: 'group', id: group.id })}
                                                        className="p-1 text-slate-400 hover:text-indigo-500 text-xs"
                                                        title="Copy Step (Cmd/Ctrl+C)"
                                                    >
                                                        <i className="ph-bold ph-copy" />
                                                    </button>
                                                    {m.computedGroups.length > 1 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => onRemoveGroup(group.id)}
                                                            className="p-1 text-slate-400 hover:text-rose-500 text-xs"
                                                            title="Delete Step"
                                                        >
                                                            <i className="ph-bold ph-x" />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Step Timeline & Pool Summary */}
                                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                                                <span className="text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                                    Pool:{' '}
                                                    <strong className={group.stepIsDeficit ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}>
                                                        {Utils.formatCurrency(group.stepNetCashflow)}/mo
                                                    </strong>
                                                </span>
                                                <span className={`h-5 px-2 rounded-full inline-flex items-center leading-none whitespace-nowrap ${group.isGroupCompleted ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 font-bold' : 'bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 font-semibold'}`}>
                                                    {group.isGroupCompleted ? '✓ Done!' : `Done: ${group.stageProjectedDate}`}
                                                </span>
                                            </div>

                                            {/* Alert Banner */}
                                            {!group.isGroupCompleted && group.stepIsDeficit && (
                                                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-500/40 px-2.5 py-1.5 text-[11px] text-rose-900 dark:text-rose-200 flex items-center justify-between gap-2">
                                                    <span>
                                                        Deficit <strong>{Utils.formatCurrency(group.stepNetCashflow)}/mo</strong>
                                                        {group.groupTotalNetAllocated > 0 ? ` (short ${Utils.formatCurrency(group.totalShortfallAmount)})` : ''}
                                                    </span>
                                                    {group.groupTotalNetAllocated > 0 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => onDistributeStepEvenly(group.id)}
                                                            className="underline font-bold hover:text-rose-700 dark:hover:text-white shrink-0"
                                                        >
                                                            Zero
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                            {group.isUnderAllocated && (
                                                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-500/40 px-2.5 py-1.5 text-[11px] text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                                                    <span><strong>{Utils.formatCurrency(group.unallocatedAmount)}/mo</strong> unallocated</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => onDistributeStepEvenly(group.id)}
                                                        className="underline font-bold hover:text-amber-700 dark:hover:text-white shrink-0"
                                                    >
                                                        Split 100%
                                                    </button>
                                                </div>
                                            )}
                                            {group.isOverAllocated && (
                                                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-500/40 px-2.5 py-1.5 text-[11px] text-rose-900 dark:text-rose-200 flex items-center justify-between gap-2">
                                                    <span>Over by <strong>{Utils.formatCurrency(Math.abs(group.unallocatedAmount))}/mo</strong></span>
                                                    <button
                                                        type="button"
                                                        onClick={() => onDistributeStepEvenly(group.id)}
                                                        className="underline font-bold hover:text-rose-700 dark:hover:text-white shrink-0"
                                                    >
                                                        Fit 100%
                                                    </button>
                                                </div>
                                            )}

                                            {/* Vertical Stack of Goals */}
                                            <div className="space-y-2.5">
                                                {group.goals.length === 0 && !(isGoalTargetGroup && activePreview?.showPreview && !activePreview.targetGoalId) ? (
                                                    <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl py-6 px-3 text-center text-xs text-slate-500">
                                                        Drag a goal here or add one below
                                                    </div>
                                                ) : (
                                                    <>
                                                        {group.goals.map(goal => {
                                                            const showBefore = Boolean(isGoalTargetGroup && activePreview?.showPreview && activePreview.targetGoalId === goal.id && activePreview.position === 'before');
                                                            const showAfter = Boolean(isGoalTargetGroup && activePreview?.showPreview && activePreview.targetGoalId === goal.id && activePreview.position === 'after');
                                                            const isBeingDraggedGoal = activePreview?.kind === 'goal' && activePreview.draggedId === goal.id;
                                                            const isGoalSelected = selectedNode?.kind === 'goal' && selectedNode.id === goal.id;
                                                            const typeIcon = goal.type === 'debt' ? '💳' : goal.type === 'pretax' ? '🛡️' : '💰';
                                                            const amountField = goal.type === 'debt' ? 'principal' : 'targetAmount';
                                                            const amountLabel = goal.type === 'debt' ? 'Balance Owed' : 'Target Goal';
                                                            const amountVal = goal.type === 'debt' ? (goal.principal ?? 0) : (goal.targetAmount ?? 0);
                                                            const cardStyle = goal.isCompleted
                                                                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-400 dark:border-emerald-500/60'
                                                                : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500/50';

                                                            return (
                                                                <React.Fragment key={goal.id}>
                                                                    {showBefore && draggedGoal && renderRoadmapGoalDropPreview(draggedGoal)}
                                                                    <div
                                                                        data-goal-card={goal.id}
                                                                        data-node-kind="goal"
                                                                        data-node-id={goal.id}
                                                                        data-is-dragged={isBeingDraggedGoal ? 'true' : undefined}
                                                                        draggable
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            onSelectNode({ kind: 'goal', id: goal.id });
                                                                        }}
                                                                        onContextMenu={(e) => onContextMenuNode(e, { kind: 'goal', id: goal.id })}
                                                                        className={`rounded-xl border ${cardStyle} ${isGoalSelected ? 'node-selected' : ''} ${isBeingDraggedGoal ? 'opacity-40 border-dashed' : ''} p-2.5 space-y-2 shadow-sm transition`}
                                                                    >
                                                                        <div className="flex items-center justify-between gap-1.5">
                                                                            <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                                                                <span className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-indigo-500 shrink-0" title="Drag goal to reorder or move step">
                                                                                    <i className="ph-bold ph-dots-six-vertical text-sm" />
                                                                                </span>
                                                                                <span className="text-xs shrink-0">{goal.isCompleted ? '✅' : typeIcon}</span>
                                                                                <input
                                                                                    type="text"
                                                                                    value={goal.name}
                                                                                    placeholder="Goal Name"
                                                                                    onChange={(e) => onUpdateGoal(goal.id, 'name', e.target.value)}
                                                                                    className="flex-1 min-w-0 bg-transparent border-b border-transparent focus:border-indigo-500 text-xs font-bold text-slate-900 dark:text-white outline-none truncate"
                                                                                />
                                                                            </div>
                                                                            <div className="flex items-center gap-0.5 shrink-0">
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => onCopyNode({ kind: 'goal', id: goal.id })}
                                                                                    className="text-slate-400 hover:text-indigo-500 p-0.5 text-xs transition"
                                                                                    title="Copy Goal (Cmd/Ctrl+C)"
                                                                                >
                                                                                    <i className="ph-bold ph-copy" />
                                                                                </button>
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => onRemoveGoal(goal.id)}
                                                                                    className="text-slate-400 hover:text-rose-500 p-0.5 text-xs transition"
                                                                                    title="Delete Goal"
                                                                                >
                                                                                    <i className="ph-bold ph-x" />
                                                                                </button>
                                                                            </div>
                                                                        </div>

                                                                        {goal.isCompleted ? (
                                                                            <div className="rounded-lg bg-emerald-100 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/40 px-2.5 py-1.5 flex items-center justify-between text-[11px] text-emerald-900 dark:text-emerald-200 font-semibold">
                                                                                <span className="flex items-center gap-1">
                                                                                    <i className="ph-fill ph-check-circle text-emerald-600 dark:text-emerald-400" /> Congrats! Complete!
                                                                                </span>
                                                                                <span className="font-mono">100%</span>
                                                                            </div>
                                                                        ) : (
                                                                            <>
                                                                                <div className="grid grid-cols-2 gap-2">
                                                                                    <div>
                                                                                        <label className="block text-[9px] uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">{amountLabel}</label>
                                                                                        <div className="relative">
                                                                                            <span className="absolute left-2 top-1 text-[11px] font-mono text-slate-400">$</span>
                                                                                            <NumberInput
                                                                                                value={amountVal}
                                                                                                syncVersion={syncVersion}
                                                                                                onChange={(val) => onUpdateGoal(goal.id, amountField, val)}
                                                                                                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-indigo-500 rounded-md pl-5 pr-2 py-1 text-xs font-mono text-slate-900 dark:text-white outline-none"
                                                                                            />
                                                                                        </div>
                                                                                    </div>
                                                                                    <div>
                                                                                        <label className="block text-[9px] uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">Monthly Pay</label>
                                                                                        <div className="relative">
                                                                                            <span className="absolute left-2 top-1 text-[11px] font-mono text-slate-400">$</span>
                                                                                            <NumberInput
                                                                                                value={goal.allocation}
                                                                                                syncVersion={syncVersion}
                                                                                                onChange={(val) => onUpdateGoal(goal.id, 'allocation', val)}
                                                                                                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-indigo-500 rounded-md pl-5 pr-2 py-1 text-xs font-mono font-bold text-indigo-700 dark:text-indigo-300 outline-none"
                                                                                            />
                                                                                        </div>
                                                                                    </div>
                                                                                </div>
                                                                                <div className="space-y-1">
                                                                                    <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                                                                                        <div className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 transition-all duration-300" style={{ width: `${goal.progressPct}%` }} />
                                                                                    </div>
                                                                                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-600 dark:text-slate-400">
                                                                                        <span>{Utils.formatPercent(goal.progressPct)} done</span>
                                                                                        <span className="font-semibold text-amber-700 dark:text-amber-300">{goal.projectedDate}</span>
                                                                                    </div>
                                                                                </div>
                                                                            </>
                                                                        )}
                                                                    </div>
                                                                    {showAfter && draggedGoal && renderRoadmapGoalDropPreview(draggedGoal)}
                                                                </React.Fragment>
                                                            );
                                                        })}
                                                        {isGoalTargetGroup && activePreview?.showPreview && !activePreview.targetGoalId && draggedGoal && (
                                                            renderRoadmapGoalDropPreview(draggedGoal)
                                                        )}
                                                    </>
                                                )}
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() => onAddGoalToGroup(group.id)}
                                                className="w-full py-1.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 flex items-center justify-center gap-1 transition"
                                            >
                                                <i className="ph-bold ph-plus" /> Add Goal
                                            </button>
                                        </div>

                                        {showGroupPreviewAfter && draggedGroup && renderRoadmapStepDropPreview(draggedGroup, activePreview?.newStepNumber ?? gIdx + 2)}
                                    </React.Fragment>
                                );
                            })}

                            {/* Add Priority Step Placeholder */}
                            <div className="shrink-0 flex items-center">
                                <button
                                    type="button"
                                    onClick={onAddGroup}
                                    className="w-44 py-6 px-4 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 bg-white/60 dark:bg-slate-900/50 hover:bg-indigo-500/5 text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 flex flex-col items-center justify-center gap-2 transition shadow-sm"
                                >
                                    <i className="ph-bold ph-plus-circle text-2xl" />
                                    <span className="text-xs font-bold">Add Priority Step</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
};
