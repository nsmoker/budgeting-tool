import React from 'react';
import { BudgetModal } from './components/BudgetModal';
import { CloseConfirmModal } from './components/CloseConfirmModal';
import { ContextMenu } from './components/ContextMenu';
import { ExpenseList } from './components/ExpenseList';
import { GoalStepsEditor } from './components/GoalStepsEditor';
import { Header } from './components/Header';
import { IncomeTaxPanel } from './components/IncomeTaxPanel';
import { RoadmapCanvas } from './components/RoadmapCanvas';
import { ToastContainer } from './components/ToastContainer';
import { UpdateModal } from './components/UpdateModal';
import { useBudgetApp } from './hooks/useBudgetApp';

export const App: React.FC = () => {
    const app = useBudgetApp();

    return (
        <div
            className="min-h-screen flex flex-col"
            onClick={(e) => {
                const target = e.target as HTMLElement;
                if (!target.closest('[data-node-kind], button, input, select, textarea')) {
                    app.handleSelectNode(null);
                }
            }}
        >
            <Header
                activeBudgetName={app.store.activeBudgetName}
                activeBudgetId={app.store.activeBudgetId}
                isDirty={app.store.isDirty}
                canUndo={app.store.canUndo()}
                canRedo={app.store.canRedo()}
                themePreference={app.themePreference}
                availableUpdateVersion={app.updateInfo?.version ?? null}
                onSave={() => void app.handleSaveCurrent()}
                onOpenBudgets={() => void app.openBudgetsModal('open')}
                onOpenUpdateModal={() => app.setUpdateModalOpen(true)}
                onUndo={app.handleUndo}
                onRedo={app.handleRedo}
                onDistributeEvenly={app.handleDistributeEvenly}
                onSetTheme={app.handleSetTheme}
            />

            {/* Hidden legacy .rmap import input (triggered from Budgets modal or File menu) */}
            <input
                ref={app.legacyImportInputRef}
                type="file"
                accept=".rmap,.json,application/json"
                className="hidden"
                onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                        void app.handleLegacyImportFile(file);
                    }
                    e.target.value = '';
                }}
            />

            <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 sm:px-6 py-5 space-y-6">
                {/* SECTION 1: VISUAL AVALANCHE FLOW VIEW */}
                <RoadmapCanvas
                    state={app.state}
                    metrics={app.metrics}
                    dropPreview={app.dropPreview}
                    selectedNode={app.selectedNode}
                    effectiveTheme={app.effectiveTheme}
                    syncVersion={app.syncVersion}
                    onSelectNode={app.handleSelectNode}
                    onContextMenuNode={app.handleContextMenuNode}
                    onZoomChange={app.handleZoomChange}
                    onToggleCoreExpenses={app.handleToggleCoreExpenses}
                    onAddExpense={app.handleAddExpense}
                    onAddDebtExpense={app.handleAddDebtExpense}
                    onUpdateExpense={app.handleUpdateExpense}
                    onRemoveExpense={app.handleRemoveExpense}
                    onAddGroup={app.handleAddGroup}
                    onUpdateGroupName={app.handleUpdateGroupName}
                    onMoveGroup={app.handleMoveGroup}
                    onRemoveGroup={app.handleRemoveGroup}
                    onDistributeStepEvenly={app.handleDistributeStepEvenly}
                    onAddGoalToGroup={app.handleAddGoalToGroup}
                    onUpdateGoal={app.handleUpdateGoal}
                    onRemoveGoal={app.handleRemoveGoal}
                    onCopyNode={app.handleCopyNode}
                />

                {/* SECTION 2: DETAILED INCOME, EXPENSES & GOAL EDITOR */}
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-1">
                    {/* Left Column (5 cols): Income, Tax Profile & Recurring Expenses List */}
                    <div className="lg:col-span-5 space-y-6">
                        <IncomeTaxPanel
                            income={app.state.income}
                            metrics={app.metrics}
                            syncVersion={app.syncVersion}
                            onUpdateIncome={app.handleUpdateIncome}
                        />
                        <ExpenseList
                            metrics={app.metrics}
                            selectedNode={app.selectedNode}
                            syncVersion={app.syncVersion}
                            onSelectNode={app.handleSelectNode}
                            onContextMenuNode={app.handleContextMenuNode}
                            onAddExpense={app.handleAddExpense}
                            onAddDebtExpense={app.handleAddDebtExpense}
                            onUpdateExpense={app.handleUpdateExpense}
                            onToggleExpenseType={app.handleToggleExpenseType}
                            onMoveExpense={app.handleMoveExpense}
                            onRemoveExpense={app.handleRemoveExpense}
                            onCopyNode={app.handleCopyNode}
                        />
                    </div>

                    {/* Right Column (7 cols): Avalanche Priority Steps & Goal Details */}
                    <div className="lg:col-span-7 space-y-4">
                        <GoalStepsEditor
                            state={app.state}
                            metrics={app.metrics}
                            dropPreview={app.dropPreview}
                            selectedNode={app.selectedNode}
                            syncVersion={app.syncVersion}
                            onSelectNode={app.handleSelectNode}
                            onContextMenuNode={app.handleContextMenuNode}
                            onToggleAllSteps={app.handleToggleAllSteps}
                            onAddGroup={app.handleAddGroup}
                            onToggleGroupCollapse={app.handleToggleGroupCollapse}
                            onMoveGroup={app.handleMoveGroup}
                            onUpdateGroupName={app.handleUpdateGroupName}
                            onRemoveGroup={app.handleRemoveGroup}
                            onDistributeStepEvenly={app.handleDistributeStepEvenly}
                            onAddGoalToGroup={app.handleAddGoalToGroup}
                            onToggleGoalCollapse={app.handleToggleGoalCollapse}
                            onUpdateGoal={app.handleUpdateGoal}
                            onMoveGoalToGroup={app.handleMoveGoalToGroup}
                            onRemoveGoal={app.handleRemoveGoal}
                            onApplyRequiredDebt={app.handleApplyRequiredDebt}
                            onCopyNode={app.handleCopyNode}
                        />
                    </div>
                </section>

                {/* Financial Disclaimer Footer */}
                <footer className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/90 rounded-2xl px-4 py-3.5 text-xs text-slate-600 dark:text-slate-400 space-y-2 transition-colors">
                    <div className="flex items-start gap-3">
                        <i className="ph-bold ph-info text-slate-500 dark:text-slate-400 text-base shrink-0 mt-0.5" />
                        <p className="leading-relaxed">
                            <strong className="text-slate-800 dark:text-slate-300">Disclaimer:</strong> This Budgeting Tool is provided for general informational, educational, and personal planning purposes only. It is not financial, investment, tax, or legal advice, and should not be relied upon as a substitute for consultation with a qualified financial planner, CPA, or legal advisor. All tax estimates, interest projections, and payoff timelines are approximations based on your inputs and simplified assumptions.
                        </p>
                    </div>
                    <p className="pt-2 border-t border-slate-200/80 dark:border-slate-800/80 text-center font-medium text-slate-700 dark:text-slate-300">
                        For mom. Sam and I love you. Please text us if you need help ❤️
                    </p>
                </footer>
            </main>

            <BudgetModal
                isOpen={app.modalOpen}
                mode={app.modalMode}
                budgets={app.budgets}
                budgetsDir={app.budgetsDir}
                activeBudgetId={app.store.activeBudgetId}
                activeBudgetName={app.store.activeBudgetName}
                isDirty={app.store.isDirty}
                loading={app.budgetsLoading}
                onClose={() => app.setModalOpen(false)}
                onSaveCurrent={app.handleSaveCurrent}
                onSaveAs={app.handleSaveAs}
                onSaveOverwrite={app.handleSaveOverwrite}
                onLoadBudget={app.handleLoadBudget}
                onCreateBudget={app.handleCreateBudget}
                onRenameBudget={app.handleRenameBudget}
                onDuplicateBudget={app.handleDuplicateBudget}
                onDeleteBudget={app.handleDeleteBudget}
                onTriggerLegacyImport={() => app.legacyImportInputRef.current?.click()}
            />

            <CloseConfirmModal
                isOpen={app.closeConfirmOpen}
                budgetName={app.store.activeBudgetName}
                onSaveAndClose={app.handleSaveAndClose}
                onDiscardAndClose={app.handleDiscardAndClose}
                onCancel={() => app.setCloseConfirmOpen(false)}
            />

            <UpdateModal
                isOpen={app.updateModalOpen}
                status={app.updateStatus}
                currentVersion={app.appVersion}
                updateInfo={app.updateInfo}
                progress={app.updateProgress}
                errorMessage={app.updateError}
                isDirty={app.store.isDirty}
                activeBudgetName={app.store.activeBudgetName}
                onClose={() => app.setUpdateModalOpen(false)}
                onRecheck={() => app.handleCheckForUpdates({ openModal: true })}
                onInstall={app.handleInstallUpdate}
            />

            <ContextMenu
                menu={app.contextMenu}
                canDeleteGroup={app.state.groups.length > 1}
                onClose={() => app.setContextMenu(null)}
                onCopy={app.handleCopyNode}
                onCut={app.handleCutNode}
                onPaste={app.handlePasteNode}
                onDuplicate={app.handleDuplicateNode}
                onDelete={app.handleDeleteNode}
            />

            <ToastContainer />
        </div>
    );
};
