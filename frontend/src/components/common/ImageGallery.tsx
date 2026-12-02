import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchWorkItemImageBlob } from '../../lib/work-items-api';

// Visor de imagenes a pantalla completa, dentro de la app: recorre todas las imagenes de la
// tarjeta con flechas, teclado (← → Esc), miniaturas o deslizando el dedo en el celular.
// Las imagenes de una tarea se piden con token (fetchWorkItemImageBlob); las que todavia no se
// subieron (vista previa) ya traen su url local.

export type GalleryImage =
  | { key: string; fileName: string; url: string }
  | { key: string; fileName: string; workItemId: string; attachmentId: string };

function useBlobUrl(workItemId: string, attachmentId: string) {
  const { data: blob, isError } = useQuery({
    queryKey: ['work-item-image', workItemId, attachmentId],
    queryFn: () => fetchWorkItemImageBlob(workItemId, attachmentId),
    staleTime: Infinity,
    gcTime: 10 * 60 * 1000,
  });
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return;
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob]);
  return { url, isError };
}

type ImgProps = { image: GalleryImage; render: (url: string | null, isError: boolean) => JSX.Element };

function RemoteImage({ workItemId, attachmentId, render }: { workItemId: string; attachmentId: string; render: ImgProps['render'] }) {
  const { url, isError } = useBlobUrl(workItemId, attachmentId);
  return render(url, isError);
}

function GalleryImg({ image, render }: ImgProps) {
  if ('url' in image) return render(image.url, false);
  return <RemoteImage workItemId={image.workItemId} attachmentId={image.attachmentId} render={render} />;
}

export function ImageGallery({
  images,
  startIndex = 0,
  onClose,
}: {
  images: GalleryImage[];
  startIndex?: number;
  onClose: () => void;
}) {
  const total = images.length;
  const [index, setIndex] = useState(() => Math.min(Math.max(startIndex, 0), Math.max(total - 1, 0)));
  const touchX = useRef<number | null>(null);
  const prev = useCallback(() => setIndex((i) => (i - 1 + total) % total), [total]);
  const next = useCallback(() => setIndex((i) => (i + 1) % total), [total]);

  useEffect(() => {
    // En captura y frenando la propagacion, para que Esc no cierre tambien el modal de abajo.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && total > 1) prev();
      else if (e.key === 'ArrowRight' && total > 1) next();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prevOverflow;
    };
  }, [prev, next, onClose, total]);

  if (total === 0) return null;
  const current = images[index];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Visor de imágenes"
      className="fixed inset-0 z-[1000] flex select-none flex-col bg-black/95"
      style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)' }}
      // Los eventos de un portal suben igual por el arbol de React: se frenan para no activar lo de abajo.
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => {
        touchX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        const start = touchX.current;
        touchX.current = null;
        if (start == null || total < 2) return;
        const dx = (e.changedTouches[0]?.clientX ?? start) - start;
        if (Math.abs(dx) > 50) (dx > 0 ? prev : next)();
      }}
    >
      <div className="flex items-center gap-3 px-4 py-3 text-white" onClick={(e) => e.stopPropagation()}>
        <span className="text-sm font-medium tabular-nums">
          {index + 1} / {total}
        </span>
        <span className="flex-1 truncate text-sm text-white/70" title={current.fileName}>
          {current.fileName}
        </span>
        <GalleryImg
          key={`dl-${current.key}`}
          image={current}
          render={(url) =>
            url ? (
              <a
                href={url}
                download={current.fileName}
                className="rounded bg-white/15 px-2 py-1 text-xs hover:bg-white/25"
                aria-label="Descargar imagen"
              >
                Descargar
              </a>
            ) : (
              <span />
            )
          }
        />
        <button
          type="button"
          onClick={onClose}
          className="flex h-10 w-10 items-center justify-center rounded-full text-2xl leading-none hover:bg-white/10"
          title="Cerrar (Esc)"
          aria-label="Cerrar visor"
        >
          ✕
        </button>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-2 sm:px-16">
        <GalleryImg
          key={current.key}
          image={current}
          render={(url, isError) =>
            url ? (
              <img
                src={url}
                alt={current.fileName}
                className="max-h-full max-w-full rounded object-contain shadow-2xl"
                onClick={(e) => e.stopPropagation()}
                draggable={false}
              />
            ) : (
              <span className="text-sm text-white/70">{isError ? 'No se pudo cargar la imagen' : 'Cargando...'}</span>
            )
          }
        />
        {total > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                prev();
              }}
              className="absolute left-2 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-3xl leading-none text-white hover:bg-white/30 sm:left-4"
              title="Anterior (←)"
              aria-label="Imagen anterior"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                next();
              }}
              className="absolute right-2 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-3xl leading-none text-white hover:bg-white/30 sm:right-4"
              title="Siguiente (→)"
              aria-label="Imagen siguiente"
            >
              ›
            </button>
          </>
        )}
      </div>

      {total > 1 && (
        <div className="flex justify-center gap-2 overflow-x-auto px-4 py-3" onClick={(e) => e.stopPropagation()}>
          {images.map((img, i) => (
            <button
              key={img.key}
              type="button"
              onClick={() => setIndex(i)}
              className={`h-14 w-14 shrink-0 overflow-hidden rounded border-2 ${
                i === index ? 'border-white' : 'border-transparent opacity-60 hover:opacity-100'
              }`}
              aria-label={`Ver imagen ${i + 1}`}
            >
              <GalleryImg
                image={img}
                render={(url) => (url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <span />)}
              />
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body,
  );
}
