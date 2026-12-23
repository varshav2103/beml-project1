import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ZoomIn, ZoomOut } from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfInlineViewerProps {
  data: ArrayBuffer;
  fileName: string;
  fallbackBlobUrl?: string;
}

export const PdfInlineViewer: React.FC<PdfInlineViewerProps> = ({
  data,
  fileName,
  fallbackBlobUrl,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [scale, setScale] = useState(1.15);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    let pdfDoc: pdfjsLib.PDFDocumentProxy | null = null;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    const renderTasks: Array<{ cancel: () => void }> = [];

    const renderPdf = async () => {
      setLoading(true);
      setError('');
      setPageCount(0);

      const host = containerRef.current;
      if (host) host.innerHTML = '';

      try {
        // Clone buffer because PDF.js transfers the ArrayBuffer to its worker
        const cloned = data.slice(0);
        loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(cloned) });
        pdfDoc = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }

        const totalPages = pdfDoc.numPages;
        setPageCount(totalPages);
        const maxPages = Math.min(totalPages, 30);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        const targetHost = containerRef.current;
        if (!targetHost) return;
        targetHost.innerHTML = '';

        for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
          if (cancelled) break;
          const page = await pdfDoc.getPage(pageNum);
          const viewport = page.getViewport({ scale });

          const wrapper = document.createElement('div');
          wrapper.className = 'mb-4 last:mb-0 flex flex-col items-center';

          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width * dpr);
          canvas.height = Math.floor(viewport.height * dpr);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;
          canvas.className = 'max-w-full h-auto shadow-md border border-slate-300 bg-white rounded-sm';

          const label = document.createElement('div');
          label.textContent = `Page ${pageNum} of ${totalPages}`;
          label.className = 'text-[11px] text-slate-500 mt-1.5 font-medium';

          wrapper.appendChild(canvas);
          wrapper.appendChild(label);
          targetHost.appendChild(wrapper);

          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            const task = page.render({ canvas, canvasContext: ctx, viewport });
            renderTasks.push(task);
            await task.promise;
          }
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Unable to render PDF pages.';
          if (!msg.toLowerCase().includes('cancelled')) {
            setError(msg);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void renderPdf();

    return () => {
      cancelled = true;
      for (const task of renderTasks) {
        try {
          task.cancel();
        } catch {
          // ignore
        }
      }
      if (loadingTask) {
        void loadingTask.destroy();
      }
      void pdfDoc;
    };
  }, [data, scale]);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded bg-white border border-slate-200 text-xs text-slate-700">
        <span className="font-medium truncate">
          {fileName}
          {pageCount > 0 ? ` · ${pageCount} ${pageCount === 1 ? 'page' : 'pages'}` : ''}
          {pageCount > 30 ? ' (showing first 30 pages — use Download for full PDF)' : ''}
        </span>
        <div className="inline-flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.15).toFixed(2))))}
            className="inline-flex items-center justify-center p-1 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
            title="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="w-12 text-center font-mono-num text-[11px] font-semibold">
            {Math.round(scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(2.2, Number((s + 0.15).toFixed(2))))}
            className="inline-flex items-center justify-center p-1 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer"
            title="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {loading && (
        <div className="py-10 text-center text-xs text-slate-500 bg-white border border-slate-200 rounded">
          Rendering PDF pages...
        </div>
      )}

      {error ? (
        fallbackBlobUrl ? (
          <iframe
            src={fallbackBlobUrl}
            title={fileName}
            className="w-full h-[640px] rounded border border-slate-300 bg-white"
          />
        ) : (
          <div className="py-8 px-4 text-center text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded">
            Could not preview this PDF inline ({error}). Please use the Download button to open it.
          </div>
        )
      ) : (
        <div
          ref={containerRef}
          className="max-h-[700px] overflow-auto p-4 rounded border border-slate-300 bg-slate-200/70"
        />
      )}
    </div>
  );
};
