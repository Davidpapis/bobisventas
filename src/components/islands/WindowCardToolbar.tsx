import { useEffect, useState } from 'react';
import { Download, Printer, ArrowLeft } from 'lucide-react';
import { downloadWindowCardPdf, type WindowCardPdfInput } from '../../lib/window-card-pdf';

interface Props {
  slug: string;
  pdfData: Omit<WindowCardPdfInput, 'withLogo'>;
}

export default function WindowCardToolbar({ slug, pdfData }: Props) {
  const [withLogo, setWithLogo] = useState(true);
  const [generating, setGenerating] = useState(false);

  function syncDomLogoMode(showLogo: boolean) {
    const hWith = document.getElementById('header-with-logo');
    const hWithout = document.getElementById('header-without-logo');
    const fWith = document.getElementById('footer-with-logo');
    const fWithout = document.getElementById('footer-without-logo');

    hWith?.classList.toggle('hidden', !showLogo);
    hWith?.classList.toggle('flex', showLogo);
    hWithout?.classList.toggle('hidden', showLogo);
    hWithout?.classList.toggle('flex', !showLogo);

    fWith?.classList.toggle('hidden', !showLogo);
    fWith?.classList.toggle('flex', showLogo);
    fWithout?.classList.toggle('hidden', showLogo);
    fWithout?.classList.toggle('flex', !showLogo);
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initial = params.get('logo') !== '0';
    setWithLogo(initial);
    syncDomLogoMode(initial);
  }, []);

  function selectMode(showLogo: boolean) {
    setWithLogo(showLogo);
    syncDomLogoMode(showLogo);
    window.history.replaceState(null, '', showLogo ? '?logo=1' : '?logo=0');
  }

  async function handleDownloadPdf() {
    setGenerating(true);
    try {
      await downloadWindowCardPdf({ ...pdfData, withLogo });
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="no-print mx-auto mb-5 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 rounded-xl border border-gold/40 bg-navy-900 px-5 py-3 text-white shadow-lg">
      <div className="flex items-center gap-3">
        <a
          href={`/propiedades/${slug}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-white/90 hover:border-gold hover:text-gold-light"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Volver
        </a>
        <span className="font-mono text-xs text-gold-light">WINDOW CARD · {pdfData.refCode}</span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => selectMode(true)}
          className={`cursor-pointer rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
            withLogo
              ? 'border-gold bg-gold/20 text-gold-light'
              : 'border-white/20 bg-transparent text-white/80 hover:border-gold'
          }`}
        >
          Con Logo
        </button>
        <button
          type="button"
          onClick={() => selectMode(false)}
          className={`cursor-pointer rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
            !withLogo
              ? 'border-gold bg-gold/20 text-gold-light'
              : 'border-white/20 bg-transparent text-white/80 hover:border-gold'
          }`}
        >
          Sin Logo
        </button>

        {/* Botón PRINCIPAL obligatorio según guía PDF: Descarga directa ligera con jsPDF (/DCTDecode) */}
        <button
          type="button"
          disabled={generating}
          onClick={handleDownloadPdf}
          className="btn-tactile btn-brand-gold ml-1 inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold disabled:opacity-60"
        >
          <Download className="h-3.5 w-3.5" />
          {generating ? 'Generando PDF...' : 'Descargar PDF ligero'}
        </button>

        {/* Botón SECUNDARIO solo para imprimir en papel */}
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
        >
          <Printer className="h-3.5 w-3.5" />
          Imprimir
        </button>
      </div>
    </div>
  );
}
