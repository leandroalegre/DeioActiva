import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { fetchWorkItemImageBlob } from "../../lib/work-items-api";
import { useZoomImage } from "./useZoomImage";

// Visor de imagenes a pantalla completa, dentro de la app: recorre todas las imagenes de la
// tarjeta con flechas, teclado (← → Esc), miniaturas o deslizando el dedo en el celular, y hacer
// zoom (ruedita, doble clic, botones/teclas + − 0, pellizcar o doble toque; ver useZoomImage).
// Las imagenes de una tarea se piden con token (fetchWorkItemImageBlob); las que todavia no se
// subieron (vista previa) ya traen su url local.

export type GalleryImage =
  | { key: string; fileName: string; url: string }
  | { key: string; fileName: string; workItemId: string; attachmentId: string };

function useBlobUrl(workItemId: string, attachmentId: string) {
  const { data: blob, isError } = useQuery({
    queryKey: ["work-item-image", workItemId, attachmentId],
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

type ImgProps = {
  image: GalleryImage;
  render: (url: string | null, isError: boolean) => JSX.Element;
};

function RemoteImage({
  workItemId,
  attachmentId,
  render,
}: {
  workItemId: string;
  attachmentId: string;
  render: ImgProps["render"];
}) {
  const { url, isError } = useBlobUrl(workItemId, attachmentId);
  return render(url, isError);
}

function GalleryImg({ image, render }: ImgProps) {
  if ("url" in image) return render(image.url, false);
  return (
    <RemoteImage
      workItemId={image.workItemId}
      attachmentId={image.attachmentId}
      render={render}
    />
  );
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
  const [index, setIndex] = useState(() =>
    Math.min(Math.max(startIndex, 0), Math.max(total - 1, 0)),
  );
  const prev = useCallback(
    () => setIndex((i) => (i - 1 + total) % total),
    [total],
  );
  const next = useCallback(() => setIndex((i) => (i + 1) % total), [total]);
  const zoom = useZoomImage(
    index,
    total > 1 ? (dir) => (dir > 0 ? next() : prev()) : undefined,
  );
  const { acercar, alejar, reset } = zoom;
  const activeThumb = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    activeThumb.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [index]);

  useEffect(() => {
    // En captura y frenando la propagacion, para que Esc no cierre tambien el modal de abajo.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft" && total > 1) prev();
      else if (e.key === "ArrowRight" && total > 1) next();
      else if (e.key === "+" || e.key === "=") acercar();
      else if (e.key === "-") alejar();
      else if (e.key === "0") reset();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = prevOverflow;
    };
  }, [prev, next, onClose, total, acercar, alejar, reset]);

  if (total === 0) return null;
  const current = images[index];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Visor de imágenes"
      className="fixed inset-0 z-[1000] flex select-none flex-col bg-black/95"
      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
      // Los eventos de un portal suben igual por el arbol de React: se frenan para no activar lo de abajo.
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div
        className="flex items-center gap-3 px-4 py-3 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="text-sm font-medium tabular-nums">
          {index + 1} / {total}
        </span>
        <span
          className="flex-1 truncate text-sm text-white/70"
          title={current.fileName}
        >
          {current.fileName}
        </span>
        <button
          type="button"
          onClick={alejar}
          disabled={!zoom.ampliada}
          className="flex h-10 w-10 items-center justify-center rounded-full text-2xl leading-none hover:bg-white/10 disabled:opacity-40"
          title="Alejar (−)"
          aria-label="Alejar"
        >
          −
        </button>
        <button
          type="button"
          onClick={reset}
          className="hidden min-w-[3.5rem] rounded-full px-2 py-1 text-xs tabular-nums hover:bg-white/10 sm:block"
          title="Tamaño original (0)"
        >
          {Math.round(zoom.escala * 100)}%
        </button>
        <button
          type="button"
          onClick={acercar}
          disabled={zoom.escala >= 5}
          className="flex h-10 w-10 items-center justify-center rounded-full text-2xl leading-none hover:bg-white/10 disabled:opacity-40"
          title="Acercar (+)"
          aria-label="Acercar"
        >
          +
        </button>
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

      <div className="relative min-h-0 flex-1">
        <div
          {...zoom.contenedorProps}
          className="absolute inset-0 flex items-center justify-center overflow-hidden px-2 sm:px-16"
        >
          <GalleryImg
            key={current.key}
            image={current}
            render={(url, isError) =>
              url ? (
                <img
                  src={url}
                  alt={current.fileName}
                  className="max-h-full max-w-full rounded object-contain shadow-2xl will-change-transform"
                  style={zoom.imagenStyle}
                  onClick={(e) => e.stopPropagation()}
                  draggable={false}
                />
              ) : (
                <span className="text-sm text-white/70">
                  {isError ? "No se pudo cargar la imagen" : "Cargando..."}
                </span>
              )
            }
          />
        </div>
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
        <div
          className="overflow-x-auto px-4 py-3"
          onClick={(e) => e.stopPropagation()}
        >
          {/* w-max + mx-auto: centrada si entra; si no, se desplaza sin cortar las primeras. */}
          <div className="mx-auto flex w-max gap-2">
          {images.map((img, i) => (
            <button
              key={img.key}
              ref={i === index ? activeThumb : undefined}
              type="button"
              onClick={() => setIndex(i)}
              className={`h-14 w-14 shrink-0 overflow-hidden rounded border-2 ${
                i === index
                  ? "border-white"
                  : "border-transparent opacity-60 hover:opacity-100"
              }`}
              aria-label={`Ver imagen ${i + 1}`}
            >
              <GalleryImg
                image={img}
                render={(url) =>
                  url ? (
                    <img
                      src={url}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span />
                  )
                }
              />
            </button>
          ))}
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
