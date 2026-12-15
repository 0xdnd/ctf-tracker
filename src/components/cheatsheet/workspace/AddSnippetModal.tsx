import React from 'react';
import { Code } from 'lucide-react';
import { Modal } from '../../common/Modal';
import { CyberSelect, CyberSelectOption } from '../../common/CyberSelect';
import { CyberButton } from '../../common/CyberButton';

const SNIPPET_CATEGORIES: CyberSelectOption[] = [
  { value: 'network', label: '01. Network Discovery & Port Scanning' },
  { value: 'web', label: '02. Web Enumeration & Fuzzing' },
  { value: 'exploitation', label: '03. Exploitation & Payloads' },
  { value: 'linux-privesc', label: '04. Linux PrivEsc & TTY' },
  { value: 'active-directory', label: '05. Windows & Active Directory' },
  { value: 'pivoting', label: '06. Pivoting & Tunneling' },
  { value: 'file-transfer', label: '07. File Transfers' },
];

interface AddSnippetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  newTitle: string;
  setNewTitle: (value: string) => void;
  newCategory: string;
  setNewCategory: (value: string) => void;
  newDesc: string;
  setNewDesc: (value: string) => void;
  newTemplate: string;
  setNewTemplate: (value: string) => void;
  newTags: string;
  setNewTags: (value: string) => void;
}

export const AddSnippetModal: React.FC<AddSnippetModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  newTitle,
  setNewTitle,
  newCategory,
  setNewCategory,
  newDesc,
  setNewDesc,
  newTemplate,
  setNewTemplate,
  newTags,
  setNewTags,
}) => {
  return (
    <Modal
      open={isOpen}
      onClose={onClose}
      labelledBy="add-custom-snippet-title"
      size="lg"
    >
      <div className="p-6 space-y-4">
        <h3 id="add-custom-snippet-title" className="text-base font-semibold text-primary flex items-center gap-2">
          <Code className="w-4 h-4 text-muted" /> Add custom snippet
        </h3>

        <form onSubmit={onSubmit} className="space-y-3 text-xs">
          <div>
            <label htmlFor="custom-snippet-title" className="block text-muted mb-1 font-semibold">
              Command Title *
            </label>
            <input
              type="text"
              id="custom-snippet-title"
              name="custom-snippet-title"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Chamilo LMS RCE Exploit"
              className="control-input !bg-surface-sunken"
            />
          </div>

          <div>
            <label htmlFor="custom-snippet-category" className="block text-muted mb-1 font-semibold">
              Category
            </label>
            <CyberSelect
              id="custom-snippet-category"
              name="custom-snippet-category"
              value={newCategory}
              onChange={setNewCategory}
              options={SNIPPET_CATEGORIES}
              variant="default"
              size="md"
              className="w-full"
              triggerClassName="w-full bg-surface-sunken"
            />
          </div>

          <div>
            <label htmlFor="custom-snippet-desc" className="block text-muted mb-1 font-semibold">
              Description
            </label>
            <input
              type="text"
              id="custom-snippet-desc"
              name="custom-snippet-desc"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Brief note on exploit parameters..."
              className="control-input !bg-surface-sunken"
            />
          </div>

          <div>
            <label htmlFor="custom-snippet-template" className="block text-muted mb-1 font-semibold">
              Command Template (Supports &#x7B;TARGET_IP&#x7D;, &#x7B;LHOST&#x7D;, &#x7B;LPORT&#x7D;) *
            </label>
            <textarea
              id="custom-snippet-template"
              name="custom-snippet-template"
              rows={3}
              required
              value={newTemplate}
              onChange={(e) => setNewTemplate(e.target.value)}
              placeholder="python3 exploit.py -t {TARGET_IP} -l {LHOST} -p {LPORT}"
              className="control-textarea !bg-surface-sunken font-mono resize-none"
            />
          </div>

          <div>
            <label htmlFor="custom-snippet-tags" className="block text-muted mb-1 font-semibold">
              Tags (Comma-separated)
            </label>
            <input
              type="text"
              id="custom-snippet-tags"
              name="custom-snippet-tags"
              value={newTags}
              onChange={(e) => setNewTags(e.target.value)}
              placeholder="rce, python, cve-2023-xxxx"
              className="control-input !bg-surface-sunken"
            />
          </div>

          <div className="modal-footer-bar !px-0 !pb-0 !pt-3 !bg-transparent">
            <CyberButton type="button" variant="secondary" size="md" onClick={onClose}>
              Cancel
            </CyberButton>
            <CyberButton type="submit" variant="primary" size="md">
              Save Snippet
            </CyberButton>
          </div>
        </form>
      </div>
    </Modal>
  );
};
