import React from 'react';
import {
  Copy,
  Download,
  Eye,
  FileText,
  FolderPlus,
  Globe,
  Link2,
  Lock,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatBytes } from '../api.js';
import ChunkPipelineVisualizer from './ChunkPipelineVisualizer.jsx';

/**
 * Primary Object Drive workspace: Bucket sidebar, Drag-and-Drop Uploader,
 * Live Chunking Pipeline Visualizer, and Object Management Table.
 */
export default function ObjectDrive({
  buckets,
  selectedBucket,
  onSelectBucket,
  newBucketName,
  setNewBucketName,
  onCreateBucket,
  onDeleteBucket,
  objects,
  searchQuery,
  setSearchQuery,
  uploadPublic,
  setUploadPublic,
  uploading,
  uploadPct,
  activeFile,
  dragActive,
  setDragActive,
  onUploadFile,
  onToggleVisibility,
  onToggleViewable,
  onPreview,
  onCopyPublicUrl,
  onCopyViewUrl,
  onVerify,
  onDownload,
  onDeleteObject,
  nodes,
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 animate-fade-in">
      <div className="doss-card rounded-2xl p-4 h-fit">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 flex items-center gap-2">
            <FolderPlus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            Storage Buckets
          </h2>
          <form onSubmit={onCreateBucket} className="flex gap-2 mb-4">
            <input
              value={newBucketName}
              onChange={(e) => setNewBucketName(e.target.value)}
              placeholder="bucket-name"
              className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-medium text-white cursor-pointer transition"
            >
              Create
            </button>
          </form>
          <div className="space-y-1">
            {buckets.map((b) => (
              <div
                key={b.id}
                onClick={() => onSelectBucket(b)}
                className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium cursor-pointer transition ${selectedBucket?.id === b.id
                      ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300 border border-transparent'
                  }`}
              >
                <span className="truncate">{b.name}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteBucket(b.id);
                  }}
                  className="text-slate-400 hover:text-rose-600 p-1 transition cursor-pointer"
                  title="Delete bucket"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
      </div>

      <div className="lg:col-span-3 space-y-5">
        <ChunkPipelineVisualizer
          nodes={nodes}
          uploading={uploading}
          uploadPct={uploadPct}
          activeFile={activeFile}
        />

        {selectedBucket && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              if (e.dataTransfer.files?.[0]) onUploadFile(e.dataTransfer.files[0]);
            }}
            className={`doss-dropzone rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-zinc-900/50 ${
              dragActive ? 'doss-dropzone-active' : ''
            }`}
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Bucket:{' '}
                <span className="font-mono text-blue-600 dark:text-blue-400">
                  {selectedBucket.name}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Drag &amp; drop a file here to chunk, SHA-256 hash, and replicate across nodes
              </p>
            </div>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={uploadPublic}
                  onChange={(e) => setUploadPublic(e.target.checked)}
                  className="accent-blue-600"
                />
                Public ACL
              </label>
              <label className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white cursor-pointer transition shadow-sm">
                <Upload className="w-3.5 h-3.5" />
        {uploading
          ? uploadPct > 0
            ? `Replicating ${uploadPct}%...`
            : 'Replicating...'
          : 'Upload Object'}
        <input
          type="file"
          className="hidden"
          disabled={uploading}
          onChange={(e) => {
            if (e.target.files?.[0]) onUploadFile(e.target.files[0]);
            e.target.value = '';
          }}
        />
      </label>
    </div>
          </div >
        )
}

<div className="doss-card rounded-2xl p-5">
  <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
        Objects ({objects.length})
      </h3>
      <div className="relative w-full sm:w-64">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filter objects..."
          className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
        />
      </div>
  </div>

  {objects.length === 0 ? (
      <div className="text-center py-14 text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-900/30">
        <FileText className="w-9 h-9 mx-auto mb-2 opacity-50" />
        <p className="text-xs">No objects found in this bucket.</p>
      </div>
      ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
            <thead className="text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 pr-4">Object Key</th>
                <th className="py-2.5 pr-4">Size</th>
                <th className="py-2.5 pr-4">Distribution</th>
                <th className="py-2.5 pr-4">SHA-256</th>
                <th className="py-2.5 pr-4">ACL</th>
                <th className="py-2.5 pr-4">Watch</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {objects.map((o) => (
                      <tr
                        key={o.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition"
                      >
                        <td className="py-3 pr-4 font-semibold text-slate-800 dark:text-slate-100">
                          {o.key}
                        </td>
                        <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                          {formatBytes(o.size_bytes)}
                        </td>
                        <td className="py-3 pr-4 text-slate-600 dark:text-slate-300 font-mono">
                          {o.chunk_count}c / RF={o.replication_factor}
                        </td>
                          <td className="py-3 pr-4 font-mono text-slate-500 dark:text-slate-400">
                            {o.sha256.slice(0, 12)}...
                          </td>
                          <td className="py-3 pr-4">
                            <button
                              onClick={() => onToggleVisibility(o)}
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium cursor-pointer transition ${o.is_public
                                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                                }`}
                            >
                              {o.is_public ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                              {o.is_public ? 'Public' : 'Private'}
                            </button>
                          </td>
                          <td className="py-3 pr-4">
                            <button
                              onClick={() => onToggleViewable(o)}
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium cursor-pointer transition ${
                                o.is_viewable
                                  ? 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                              }`}
                              title="Toggle selective watch/view link"
                            >
                              <Eye className="w-3 h-3" />
                              {o.is_viewable ? 'Watch ON' : 'Watch OFF'}
                            </button>
                          </td>
                          <td className="py-3 text-right space-x-1">
                            <button
                              onClick={() => onPreview(o)}
                              className="p-1.5 rounded-lg hover:bg-sky-50 dark:hover:bg-sky-500/15 text-sky-600 dark:text-sky-400 cursor-pointer transition"
                              title="Preview file"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {o.is_viewable && (
                              <button
                                onClick={() => onCopyViewUrl(o)}
                                className="p-1.5 rounded-lg hover:bg-sky-50 dark:hover:bg-sky-500/15 text-sky-600 dark:text-sky-400 cursor-pointer transition"
                                title="Copy watch/view link"
                              >
                                <Link2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {o.is_public && (
                              <button
                                onClick={() => onCopyPublicUrl(o)}
                                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer transition"
                                title="Copy public link"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              onClick={() => onVerify(o)}
                              className="p-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 cursor-pointer transition"
                              title="Verify chunk & replica checksums"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => onDownload(o)}
                              className="p-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-500/15 text-blue-600 dark:text-blue-400 cursor-pointer transition"
                              title="Download"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => onDeleteObject(o.id)}
                              className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 cursor-pointer transition"
                              title="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                      </tr>
                  ))}
                    </tbody>
                  </table>
            </div>
          )}
            </div>
          </div>
      </div>
      );
}
