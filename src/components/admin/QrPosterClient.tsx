'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Copy, ExternalLink, Printer, RefreshCw } from 'lucide-react';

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
      {/* Toolbar */}
      <div className="no-print flex flex-wrap items-end justify-between gap-4 border-b border-[#E6E3DC] pb-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#141413]">Wall QR Poster</h1>
          <p className="mt-1 text-xs text-[#5C5A54]">
            Print on A4 paper and mount at reception. Regenerating immediately revokes old sheets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#141413] px-3.5 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#2A2927]"
          >
            <Printer className="h-3.5 w-3.5" />
            Print A4
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D8D5CD] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#F5F3EE]"
          >
            <Copy className="h-3.5 w-3.5" />
            {copied ? 'Copied' : 'Copy link'}
          </button>

          <a
            href={scanUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D8D5CD] bg-white px-3 py-2 text-xs font-medium text-[#141413] hover:bg-[#F5F3EE]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Test scan
          </a>

          <button
            type="button"
            onClick={() => setConfirmRegenerate(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E7C2C2] bg-white px-3 py-2 text-xs font-medium text-[#B91C1C] hover:bg-[#FDF2F2]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Regenerate
          </button>
        </div>
      </div>

      {/* Regenerate Confirmation Modal */}
      {confirmRegenerate && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/40 p-4">
          <div className="w-full max-w-md border border-[#DFDCD4] bg-white p-6 shadow-xl">
            <h2 className="text-base font-semibold text-[#141413]">Regenerate Office QR Code?</h2>
            <p className="mt-2 text-xs leading-relaxed text-[#5C5A54]">
              The currently printed poster and any photos of it will stop working immediately. You
              will need to print the newly generated A4 sheet.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRegenerate(false)}
                className="rounded-md border border-[#D8D5CD] bg-white px-3.5 py-2 text-xs font-medium text-[#5C5A54]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={regenerating}
                onClick={handleRegenerate}
                className="rounded-md bg-[#B91C1C] px-4 py-2 text-xs font-medium text-white hover:bg-[#991B1B] disabled:opacity-50"
              >
                {regenerating ? 'Regenerating...' : 'Invalidate old QR'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Swiss Architectural A4 Wall Poster */}
      <div className="print-poster mx-auto max-w-xl border border-[#141413] bg-white">
        {/* Masthead */}
        <div className="flex items-center justify-between border-b border-[#141413] px-8 py-5">
          <span className="font-mono text-[11px] font-semibold tracking-widest text-[#141413] uppercase">
            Attendance Terminal
          </span>
          <span className="font-mono text-[11px] text-[#5C5A54]">REF #{tokenPrefix}</span>
        </div>

        {/* Title & QR */}
        <div className="px-8 py-10 text-center">
          <h2 className="text-3xl font-bold tracking-tight text-[#141413]">{hubName}</h2>
          <p className="mt-2 text-sm text-[#5C5A54]">
            Scan on arrival to Check In · Scan on departure to Check Out
          </p>

          <div
            className="mx-auto my-9 flex w-fit items-center justify-center border border-[#141413] bg-white p-5"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
        </div>

        {/* 3-Column Swiss Grid Steps */}
        <div className="grid grid-cols-3 divide-x divide-[#141413] border-t border-[#141413] text-left">
          <div className="p-5">
            <p className="font-mono text-xs font-bold text-[#141413]">01</p>
            <p className="mt-1.5 text-xs font-semibold text-[#141413]">Point Camera</p>
            <p className="mt-1 text-[11px] leading-snug text-[#5C5A54]">
              Use your phone&apos;s standard Camera app.
            </p>
          </div>
          <div className="p-5">
            <p className="font-mono text-xs font-bold text-[#141413]">02</p>
            <p className="mt-1.5 text-xs font-semibold text-[#141413]">Chrome / Safari</p>
            <p className="mt-1 text-[11px] leading-snug text-[#5C5A54]">
              Open in your main browser, not WhatsApp.
            </p>
          </div>
          <div className="p-5">
            <p className="font-mono text-xs font-bold text-[#141413]">03</p>
            <p className="mt-1.5 text-xs font-semibold text-[#141413]">Tap to Punch</p>
            <p className="mt-1 text-[11px] leading-snug text-[#5C5A54]">
              One tap logs your daily arrival or exit.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[#E6E3DC] px-8 py-3 font-mono text-[10px] text-[#8C8980]">
          <span>STAFF ALLOWLIST REQUIRED</span>
          <span>ISSUED {updatedAtLabel.toUpperCase()}</span>
        </div>
      </div>
    </div>
  );
}
