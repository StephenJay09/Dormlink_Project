import { ExternalLink, Download } from 'lucide-react';
import { Modal } from './Modal';

interface FilePreviewModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  url: string | null;
}

export function FilePreviewModal({ open, onClose, title, url }: FilePreviewModalProps) {
  if (!url) return null;
  const isPdf = url.toLowerCase().endsWith('.pdf');

  return (
    <Modal open={open} onClose={onClose} title={title} size="xl">
      <div className="flex items-center justify-end gap-2 mb-3">
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700"
        >
          <ExternalLink className="w-3.5 h-3.5" /> Open in new tab
        </a>
        <a
          href={url}
          download
          className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-[#1E3A5F] hover:bg-[#294d7a] text-white"
        >
          <Download className="w-3.5 h-3.5" /> Download
        </a>
      </div>
      <div className="bg-slate-100 rounded-xl border border-slate-200 overflow-hidden flex items-center justify-center min-h-[420px]">
        {isPdf ? (
          <iframe src={url} title={title} className="w-full h-[540px] border-0 bg-white" />
        ) : (
          <img src={url} alt={title} className="max-h-[540px] w-auto object-contain" />
        )}
      </div>
    </Modal>
  );
}
