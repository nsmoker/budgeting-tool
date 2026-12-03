import React, { useEffect, useState } from 'react';
import { Utils } from '../utils';

interface NumberInputProps {
    id?: string;
    value: number;
    onChange: (value: number) => void;
    syncVersion: number;
    min?: number;
    max?: number;
    className?: string;
    title?: string;
    placeholder?: string;
    'aria-label'?: string;
}

/**
 * Precision-preserving floating-point number input (`step="any"`).
 * - Never enforces artificial increment rounding (accepts arbitrary IEEE-754 doubles).
 * - Preserves in-progress edits like `"12."` or `""` while focused without cursor jumps.
 * - Immediately resyncs when `syncVersion` bumps (Undo, Redo, Load Budget, Split Evenly, etc.).
 */
export const NumberInput: React.FC<NumberInputProps> = ({
    id,
    value,
    onChange,
    syncVersion,
    min = 0,
    max,
    className,
    title,
    placeholder,
    'aria-label': ariaLabel
}) => {
    const [focused, setFocused] = useState(false);
    const [draft, setDraft] = useState(() => Utils.formatEditableNumber(value));

    useEffect(() => {
        if (!focused) {
            setDraft(Utils.formatEditableNumber(value));
        }
    }, [value, focused]);

    useEffect(() => {
        setDraft(Utils.formatEditableNumber(value));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [syncVersion]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.value;
        setDraft(raw);
        if (raw.trim() === '' || raw === '-' || raw === '.') {
            onChange(0);
            return;
        }
        const parsed = Number.parseFloat(raw);
        if (Number.isFinite(parsed)) {
            onChange(parsed);
        }
    };

    const handleBlur = () => {
        setFocused(false);
        setDraft(Utils.formatEditableNumber(value));
    };

    return (
        <input
            id={id}
            type="number"
            step="any"
            min={min}
            max={max}
            value={focused ? draft : Utils.formatEditableNumber(value)}
            onFocus={() => {
                setFocused(true);
                setDraft(Utils.formatEditableNumber(value));
            }}
            onBlur={handleBlur}
            onChange={handleChange}
            className={className}
            title={title}
            placeholder={placeholder}
            aria-label={ariaLabel}
        />
    );
};
