import React from 'react';
import { formatBytes } from '../api.js';

/**
 * Modal for previewing text, image, video, audio, and PDF objects reassembled from storage nodes.
 */
export default function PreviewModal({ previewTarget, previewData, onDownload, onClose }) {
  if (!previewTarget) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fade-in">
      <div className="doss-card rounded-2xl max-w-4xl w-full p-6 shadow-2xl">
        <div className="flex justify-between items-center mb-4">
          <div>
            <h3 className="font-semibold text-base text-slate-900">
              Preview: <span className="font-mono text-indigo-600">{previewTarget.key}</span>
            </h3>
            <p className="text-[11px] font-mono text-slate-500">
              {previewTarget.content_type} · {formatBytes(previewTarget.size_bytes)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onDownload(previewTarget)}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-medium text-white cursor-pointer transition"
            >
              Download
            </button>
            <button
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium cursor-pointer transition"
            >
              Close
            </button>
          </div>
        </div>

        {!previewData ? (
          <div className="py-16 text-center text-xs text-slate-500">
            Reassembling chunks from storage nodes...
          </div>
        ) : previewData.text !== null ? (
          <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-slate-100 max-h-[70vh] overflow-auto whitespace-pre-wrap">
            {previewData.text}
          </pre>
        ) : previewData.contentType.startsWith('image/') ? (
          <div className="flex justify-center bg-slate-100 rounded-xl p-4 border border-slate-200">
            <img
              src={previewData.url}
              alt={previewTarget.key}
              className="max-h-[70vh] rounded-lg object-contain"
            />
          </div>
        ) : previewData.contentType.startsWith('video/') ? (
          <video
            src={previewData.url}
            controls
            autoPlay
            className="w-full max-h-[70vh] rounded-xl bg-black border border-slate-200"
          />
        ) : previewData.contentType.startsWith('audio/') ? (
          <div className="p-8 bg-slate-100 rounded-xl border border-slate-200 flex justify-center">
            <audio src={previewData.url} controls autoPlay className="w-full" />
          </div>
        ) : previewData.contentType === 'application/pdf' ? (
          <iframe
            src={previewData.url}
            title={previewTarget.key}
            className="w-full h-[70vh] rounded-xl border border-slate-200 bg-white"
          />
        ) : (
          <div className="py-12 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
            Preview is not supported for <span className="font-mono">{previewData.contentType}</span>. Use Download above.
          </div>
        )}
      </div>
    </div>
  );
}
