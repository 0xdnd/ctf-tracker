import React, { useState } from 'react';
import { Eye, Pencil } from 'lucide-react';
import { GlobalVariables } from '../../types';
import { ObsidianMarkdownBody } from '../cheatsheet/ObsidianMarkdownBody';
import { SegmentedControl } from '../common/SegmentedControl';

export interface QuickNotesFieldProps
  extends Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> {
  value: string;
  onChange: (value: string) => void;
  globalVars: GlobalVariables;
  soundEnabled: boolean;
  /** The machine's IP: `{TARGET}` in its notes always means this machine. */
  targetIp?: string;
  /** Extra classes for the preview panel (match the textarea's surface). */
  previewClassName?: string;
}

/**
 * Machine quick notes: the existing autosaving textarea plus a Preview mode
 * that renders the notes like the notes workspace (code blocks get Copy with
 * variables filled in, placeholders show as chips).
 */
export const QuickNotesField: React.FC<QuickNotesFieldProps> = ({
  value,
  onChange,
  globalVars,
  soundEnabled,
  targetIp,
  previewClassName = '',
  ...textareaProps
}) => {
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');

  const handleToggleCheckbox = (lineIndex: number, newChecked: boolean) => {
    const lines = value.split('\n');
    if (lineIndex >= 0 && lineIndex < lines.length) {
      const line = lines[lineIndex];
      const updatedLine = newChecked
        ? line.replace(/^([-*]\s+\[)[ ](\])/, '$1x$2')
        : line.replace(/^([-*]\s+\[)[xX](\])/, '$1 $2');
      lines[lineIndex] = updatedLine;
      onChange(lines.join('\n'));
    }
  };

  return (
    <div className="space-y-2">
      <SegmentedControl<'preview' | 'edit'>
        ariaLabel="Preview or edit notes"
        mode="group"
        size="md"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'preview', label: 'Preview', icon: <Eye className="h-3.5 w-3.5" /> },
          { value: 'edit', label: 'Edit', icon: <Pencil className="h-3.5 w-3.5" /> },
        ]}
      />

      {mode === 'edit' ? (
        <textarea {...textareaProps} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <div
          data-testid="quick-notes-preview"
          className={`rounded-md border border-subtle bg-surface-sunken p-3 text-primary ${previewClassName}`}
        >
          {value.trim() ? (
            <ObsidianMarkdownBody
              content={value}
              globalVars={globalVars}
              soundEnabled={soundEnabled}
              fontSize="sm"
              targetIp={targetIp}
              onToggleCheckbox={handleToggleCheckbox}
            />
          ) : (
            <p className="text-xs text-muted">No notes yet. Switch to Edit to write some.</p>
          )}
        </div>
      )}
    </div>
  );
};
