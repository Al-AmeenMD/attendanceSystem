'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Copy, ExternalLink, Printer, RefreshCw, ShieldAlert } from 'lucide-react';

export function QrPosterClient({
  hubName,
  scanUrl,
  qrSvg,
  tokenPrefix,
  updatedAtLabel,
}: {
  hubName: string;
  scanUrl: string;
  qrSvg: string;
  tokenPrefix: string;
  updatedAtLabel: string;
}) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  async function handleCopy() {
    await navigator.clipboard.writeText(scanUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleRegenerate() {
    setRegenerating(true);
    try {
      const res = await fetch('/api/admin/qr/regenerate', { method: 'POST' });
      if (res.ok) {
        setConfirmRegenerate(false);
        router.refresh();
      }
    } finally {
      setRegenerating(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Admin Controls (Hidden on Paper Print) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div>
          <h1 className="text-base font-bold text-slate-900">Printable Office QR Poster</h1>
          <p className="text-xs text-slate-500">
            Print on A4 paper and mount at your hub entrance. Regenerating invalidates old sheets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Printer className="h-4 w-4" />
            Print A4 Poster
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Copy className="h-3.5 w-3.5" />
            {copied ? 'Copied!' : 'Copy URL'}
          </button>

          <a
            href={scanUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Test Scan Page
          </a>

          <button
            type="button"
            onClick={() => setConfirmRegenerate(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Regenerate QR
          </button>
        </div>
      </div>

      {/* Regenerate Confirmation Modal */}
      {confirmRegenerate && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center gap-2.5 text-rose-600">
              <ShieldAlert className="h-5 w-5" />
              <h2 className="text-base font-bold text-slate-900">Regenerate Office QR Code?</h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              The currently printed wall poster (and any saved photos of it) will stop working
              immediately. You will need to print the newly generated A4 poster.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRegenerate(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={regenerating}
                onClick={handleRegenerate}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {regenerating ? 'Regenerating...' : 'Yes, Invalidate Old QR'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable A4 Poster */}
      <div className="print-poster mx-auto max-w-xl rounded-3xl border-2 border-slate-900 bg-white p-8 text-center shadow-sm sm:p-12">
        <p className="inline-block rounded-full bg-slate-900 px-4 py-1 text-xs font-bold tracking-widest text-white uppercase">
          Staff Attendance Check-In
        </p>

        <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900">{hubName}</h2>
        <p className="mt-1.5 text-sm text-slate-600">
          Scan on arrival to Check In · Scan when leaving to Check Out
        </p>

        <div
          className="mx-auto my-8 flex w-fit items-center justify-center rounded-3xl border-2 border-slate-200 bg-white p-5"
          dangerouslySetInnerHTML={{ __html: qrSvg }}
        />

        <div className="mx-auto grid max-w-md grid-cols-3 gap-3 text-left text-xs">
          <div className="rounded-2xl bg-slate-50 p-3.5">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
              1
            </span>
            <p className="mt-2 font-bold text-slate-900">Scan QR Code</p>
            <p className="mt-0.5 text-[11px] text-slate-600">
              Use your phone&apos;s standard Camera app.
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-3.5">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
              2
            </span>
            <p className="mt-2 font-bold text-slate-900">Chrome / Safari</p>
            <p className="mt-0.5 text-[11px] text-slate-600">
              Open in your main browser (not WhatsApp).
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-3.5">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
              3
            </span>
            <p className="mt-2 font-bold text-slate-900">One-Tap Punch</p>
            <p className="mt-0.5 text-[11px] text-slate-600">
              Tap Check In in the morning &amp; Check Out at close.
            </p>
          </div>
        </div>

        <div className="mt-8 border-t border-slate-200 pt-4 text-[11px] text-slate-400">
          Poster Ref #{tokenPrefix} · Updated {updatedAtLabel}
        </div>
      </div>
    </div>
  );
}
