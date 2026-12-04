import { useState, useRef, useCallback, useEffect } from 'react';
import { useI18n } from '@/lib/i18n';
import { Crop, RotateCcw, Check, X } from 'lucide-react';

interface AvatarCropperProps {
  file: File;
  onCancel: () => void;
  onConfirm: (blob: Blob) => void;
}

export default function AvatarCropper({ file, onCancel, onConfirm }: AvatarCropperProps) {
  const { t } = useI18n();
  const [imgSrc, setImgSrc] = useState<string | null>(null);
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [scale, setScale] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, posX: 0, posY: 0 });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const SIZE = 240;

  useEffect(() => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const src = e.target?.result as string;
      setImgSrc(src);
      const img = new Image();
      img.onload = () => {
        setImgEl(img);
        const minScale = Math.max(SIZE / img.width, SIZE / img.height);
        setScale(minScale);
        setPos({ x: 0, y: 0 });
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  }, [file]);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    setDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, posX: pos.x, posY: pos.y };
  }, [pos]);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;
    setPos({ x: dragStart.current.posX + dx, y: dragStart.current.posY + dy });
  }, [dragging]);

  const onPointerUp = useCallback(() => setDragging(false), []);

  const handleConfirm = useCallback(() => {
    if (!imgEl) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const container = containerRef.current;
    const containerSize = container?.clientWidth ?? SIZE;
    const displayScale = SIZE / containerSize;

    const drawW = imgEl.width * scale;
    const drawH = imgEl.height * scale;
    const offsetX = (SIZE - drawW) / 2 + pos.x * displayScale;
    const offsetY = (SIZE - drawH) / 2 + pos.y * displayScale;

    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.drawImage(imgEl, offsetX, offsetY, drawW, drawH);

    canvas.toBlob((blob) => {
      if (blob) onConfirm(blob);
    }, 'image/jpeg', 0.9);
  }, [imgEl, scale, pos, onConfirm]);

  const reset = () => {
    if (imgEl) {
      const minScale = Math.max(SIZE / imgEl.width, SIZE / imgEl.height);
      setScale(minScale);
      setPos({ x: 0, y: 0 });
    }
  };

  if (!imgSrc) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
        <div className="w-8 h-8 border-[3px] border-white/30 border-t-white rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-md overflow-hidden fade-up">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Crop className="w-4.5 h-4.5 text-blue-500" />
            {t('profile.cropTitle')}
          </h3>
          <button onClick={onCancel} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5">
          <div
            ref={containerRef}
            className="relative mx-auto rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 touch-none select-none"
            style={{ width: 'min(280px, 80vw)', height: 'min(280px, 80vw)' }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerLeave={onPointerUp}
          >
            {imgSrc && (
              <img
                src={imgSrc}
                alt="Crop preview"
                draggable={false}
                className="absolute top-1/2 left-1/2 pointer-events-none max-w-none"
                style={{
                  transform: `translate(-50%, -50%) translate(${pos.x}px, ${pos.y}px) scale(${scale})`,
                  transformOrigin: 'center',
                }}
              />
            )}
            <div className="absolute inset-0 pointer-events-none rounded-2xl ring-2 ring-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
            <div className="absolute inset-0 pointer-events-none rounded-2xl">
              <div className="absolute top-1/3 left-0 right-0 h-px bg-white/30" />
              <div className="absolute top-2/3 left-0 right-0 h-px bg-white/30" />
              <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/30" />
              <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/30" />
            </div>
          </div>

          <div className="mt-5 flex items-center gap-3">
            <button
              onClick={reset}
              className="flex-shrink-0 w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700 transition"
              title={t('profile.cropReset')}
            >
              <RotateCcw className="w-4.5 h-4.5" />
            </button>
            <div className="flex-1">
              <input
                type="range"
                min={0.5}
                max={4}
                step={0.01}
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
                className="w-full accent-blue-500"
              />
            </div>
          </div>

          <p className="mt-3 text-xs text-slate-400 text-center">{t('profile.cropHint')}</p>

          <div className="mt-5 flex gap-3">
            <button
              onClick={onCancel}
              className="flex-1 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-sm hover:bg-slate-200 dark:hover:bg-slate-700 transition"
            >
              {t('common.cancel')}
            </button>
            <button
              onClick={handleConfirm}
              className="flex-1 py-3 rounded-xl bg-gradient-to-r from-blue-500 to-blue-700 text-white font-bold text-sm hover:opacity-90 hover:scale-[1.02] active:scale-95 transition flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20"
            >
              <Check className="w-4.5 h-4.5" />
              {t('profile.cropConfirm')}
            </button>
          </div>
        </div>
      </div>
      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}
