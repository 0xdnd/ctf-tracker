import { useState } from 'react';
import type { GlobalVariables, Machine } from '../../types';
import type { Credential } from '../../types/loot';
import type { ThemePreset } from '../../store/ctfTheme';
import { BRAND_THEMES } from '../../store/useCtfStore';
import { confirmAction } from '../../store/useConfirmStore';
import { useToastStore } from '../../store/useToastStore';
import { playCyberSound, safeCopyToClipboard } from '../../utils/helpers';
import { inlineIndexedDbImages } from '../../utils/imageExportInliner';
import { downloadWriteupHtml } from '../../utils/writeupHtmlExporter';
import { printWriteupAsPdf } from '../../utils/writeupPrintExporter';
import { buildWriteupAiBrief, type AiBriefMode } from '../../utils/writeupAiBrief';
import {
  buildAutoFilledTargetReport,
  generateWriteupTemplate,
  WRITEUP_TEMPLATES,
  type WriteupTemplateId,
} from '../../utils/writeupTemplates';
import { sanitizeFilename } from '../../utils/workspaceStorage';
import { resolveMachineTargetIp } from '../../hooks/useActiveTargetIp';
import type { CptsNoteEntry } from '../../utils/obsidianManualUtils';

interface UseWriteupExportActionsParams {
  selectedMachine: Machine | undefined;
  editorContent: string;
  machineTemplate: string;
  profileId: string;
  appBrand: string;
  themePreset: ThemePreset | string;
  isDark: boolean;
  globalVars: GlobalVariables;
  soundEnabled: boolean;
  customNotes: readonly CptsNoteEntry[];
  userNotes: readonly CptsNoteEntry[];
  credentials: readonly Credential[];
  onReplaceContent: (nextContent: string) => void;
}

export function useWriteupExportActions({
  selectedMachine,
  editorContent,
  machineTemplate,
  profileId,
  appBrand,
  themePreset,
  isDark,
  globalVars,
  soundEnabled,
  customNotes,
  userNotes,
  credentials,
  onReplaceContent,
}: UseWriteupExportActionsParams) {
  const [copied, setCopied] = useState(false);

  const getExportOptions = () => {
    const activeBrandObj = BRAND_THEMES.find((b) => b.id === appBrand) || BRAND_THEMES[0];
    return {
      brandName: `${activeBrandObj.namePrefix}${activeBrandObj.nameSuffix}`,
      themePreset,
      colorMode: (isDark ? 'dark' : 'light') as 'dark' | 'light',
      globalVars,
      targetIp: selectedMachine ? resolveMachineTargetIp(selectedMachine, globalVars.targetIp) : undefined,
    };
  };

  const handleCopyMarkdown = async () => {
    const inlined = await inlineIndexedDbImages(editorContent, profileId);
    await safeCopyToClipboard(inlined);
    setCopied(true);
    if (soundEnabled) playCyberSound('copy');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadMarkdown = async () => {
    if (!selectedMachine) return;
    const inlined = await inlineIndexedDbImages(editorContent, profileId);
    const blob = new Blob([inlined], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const rawSlug = (selectedMachine.name || 'writeup').toLowerCase().replace(/[^a-z0-9]/g, '-');
    link.download = `${sanitizeFilename(rawSlug, 'writeup')}-writeup.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (soundEnabled) playCyberSound('root');
  };

  const handleDownloadHtml = async () => {
    if (!selectedMachine) return;
    const inlined = await inlineIndexedDbImages(editorContent, profileId);
    downloadWriteupHtml(selectedMachine, inlined, getExportOptions());
    if (soundEnabled) playCyberSound('export');
  };

  const handleExportPdf = async () => {
    if (!selectedMachine) return;
    const inlined = await inlineIndexedDbImages(editorContent, profileId);
    await printWriteupAsPdf(selectedMachine, inlined, getExportOptions());
    if (soundEnabled) playCyberSound('export');
  };

  const handleCopyAiBrief = async (mode: AiBriefMode, includeSecrets: boolean) => {
    if (!selectedMachine) return;
    const targetLower = selectedMachine.name.toLowerCase();
    const boundNote =
      customNotes.find((n) => n.title.toLowerCase().includes(targetLower)) ||
      userNotes.find((n) => n.title.toLowerCase().includes(targetLower));
    const brief = buildWriteupAiBrief({
      mode,
      machine: selectedMachine,
      draft: editorContent,
      fieldLog: boundNote?.rawMarkdown,
      credentials,
      includeSecrets,
    });
    await safeCopyToClipboard(brief);
    if (soundEnabled) playCyberSound('copy');
    useToastStore.getState().addToast({
      type: 'success',
      message: includeSecrets
        ? 'AI report brief copied (includes flags/secrets)'
        : 'AI report brief copied (flags & secrets redacted)',
    });
  };

  const handleResetToTemplate = async () => {
    if (!selectedMachine) return;
    const ok = await confirmAction({
      title: `Reset writeup for ${selectedMachine.name}?`,
      body: 'This replaces the current writeup with the standard template. Unsaved edits will be lost.',
      confirmLabel: 'Reset',
      tone: 'danger',
    });
    if (ok) {
      onReplaceContent(machineTemplate || generateWriteupTemplate(selectedMachine));
      if (soundEnabled) playCyberSound('root');
    }
  };

  const handleSelectTemplate = async (templateId: WriteupTemplateId) => {
    if (!selectedMachine) return;
    const meta = WRITEUP_TEMPLATES.find((t) => t.id === templateId);
    const hasUnsavedOrSavedEdits =
      Boolean(selectedMachine.writeupMarkdown?.trim()) ||
      (Boolean(editorContent.trim()) && editorContent !== machineTemplate);
    if (hasUnsavedOrSavedEdits) {
      const ok = await confirmAction({
        title: `Apply ${meta?.label ?? templateId} template?`,
        body: 'This replaces the current writeup content with the selected report structure.',
        confirmLabel: 'Apply template',
        tone: 'danger',
      });
      if (!ok) return;
    }
    onReplaceContent(generateWriteupTemplate(selectedMachine, templateId));
    if (soundEnabled) playCyberSound('root');
    useToastStore.getState().addToast({
      type: 'success',
      message: `Applied ${meta?.label ?? templateId} template`,
    });
  };

  const handleAutoFillTarget = async () => {
    if (!selectedMachine) return;
    const targetLower = selectedMachine.name.toLowerCase();
    const boundNote =
      customNotes.find((n) => n.title.toLowerCase().includes(targetLower)) ||
      userNotes.find((n) => n.title.toLowerCase().includes(targetLower));

    const { markdown, stats } = buildAutoFilledTargetReport({
      machine: selectedMachine,
      credentials,
      fieldLogTitle: boundNote?.title,
      fieldLogMarkdown: boundNote?.rawMarkdown,
    });

    if (!markdown) {
      useToastStore.getState().addToast({
        type: 'info',
        message: `No recorded ports, findings, vault loot, or notes found for ${selectedMachine.name} yet.`,
      });
      return;
    }

    const parts = [
      stats.ports > 0 ? `${stats.ports} port${stats.ports === 1 ? '' : 's'}` : '',
      stats.findings > 0 ? `${stats.findings} finding${stats.findings === 1 ? '' : 's'}` : '',
      stats.creds > 0 ? `${stats.creds} credential${stats.creds === 1 ? '' : 's'}` : '',
      stats.hasNotes ? 'notes' : '',
    ].filter(Boolean);

    const summaryLabel = parts.length > 0 ? parts.join(', ') : 'lab telemetry';

    const hasExistingEdits =
      Boolean(selectedMachine.writeupMarkdown?.trim()) ||
      (Boolean(editorContent.trim()) && editorContent !== machineTemplate);

    if (hasExistingEdits) {
      const ok = await confirmAction({
        title: `Auto-fill Executive Report for ${selectedMachine.name}?`,
        body: `This replaces the current draft with an Executive Report populated from ${summaryLabel}.`,
        confirmLabel: 'Auto-fill report',
        tone: 'danger',
      });
      if (!ok) return;
    }

    onReplaceContent(markdown);
    if (soundEnabled) playCyberSound('root');
    useToastStore.getState().addToast({
      type: 'success',
      message: `Auto-filled Executive Report (${summaryLabel})`,
    });
  };

  return {
    copied,
    handleCopyMarkdown,
    handleDownloadMarkdown,
    handleDownloadHtml,
    handleExportPdf,
    handleCopyAiBrief,
    handleResetToTemplate,
    handleSelectTemplate,
    handleAutoFillTarget,
  };
}
