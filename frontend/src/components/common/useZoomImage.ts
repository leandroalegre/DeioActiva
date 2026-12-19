import { useCallback, useEffect, useRef, useState } from "react";
import type * as React from "react";

/**
 * Zoom y desplazamiento para la imagen del visor.
 * - PC: ruedita del mouse (acerca hacia donde apunta), doble clic, botones/teclas + − 0,
 *   y arrastrar con el mouse cuando está ampliada.
 * - Celular: pellizcar con dos dedos, doble toque, y arrastrar con un dedo cuando está ampliada.
 *   Sin zoom, deslizar el dedo a los costados pasa de imagen (onSwipe).
 */
const MIN = 1;
const MAX = 5;
const PASO = 1.5;
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);

export function useZoomImage(
  resetKey: unknown,
  onSwipe?: (dir: 1 | -1) => void,
) {
  const [escala, setEscala] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [interactuando, setInteractuando] = useState(false);
  const contRef = useRef<HTMLDivElement>(null);
  const estado = useRef({ escala: 1, x: 0, y: 0 });
  estado.current = { escala, x: pos.x, y: pos.y };
  // Si hubo arrastre, el clic que viene después no debe cerrar el visor.
  const arrastro = useRef(false);
  const gesto = useRef<{
    tipo: "pan" | "pinch" | "swipe" | null;
    x: number;
    y: number;
    px: number;
    py: number;
    dist: number;
    escala: number;
    ultimoToque: number;
  }>({
    tipo: null,
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    dist: 0,
    escala: 1,
    ultimoToque: 0,
  });

  const reset = useCallback(() => {
    setEscala(1);
    setPos({ x: 0, y: 0 });
  }, []);
  useEffect(() => {
    reset();
  }, [resetKey, reset]);

  // Punto (relativo al centro del área) → zoom hacia ese punto.
  const relativo = (clientX: number, clientY: number) => {
    const r = contRef.current?.getBoundingClientRect();
    if (!r) return { x: 0, y: 0 };
    return {
      x: clientX - (r.left + r.width / 2),
      y: clientY - (r.top + r.height / 2),
    };
  };

  const zoomA = useCallback(
    (nueva: number, punto = { x: 0, y: 0 }) => {
      const { escala: s, x, y } = estado.current;
      const s2 = clamp(nueva, MIN, MAX);
      if (s2 === MIN) {
        reset();
        return;
      }
      const k = s2 / s;
      setEscala(s2);
      setPos({
        x: punto.x - (punto.x - x) * k,
        y: punto.y - (punto.y - y) * k,
      });
    },
    [reset],
  );

  const acercar = useCallback(
    () => zoomA(estado.current.escala * PASO),
    [zoomA],
  );
  const alejar = useCallback(
    () => zoomA(estado.current.escala / PASO),
    [zoomA],
  );

  const alternar = (clientX: number, clientY: number) => {
    if (estado.current.escala > 1) reset();
    else zoomA(2.5, relativo(clientX, clientY));
  };

  // La ruedita necesita listener no pasivo para poder frenar el scroll de la página.
  useEffect(() => {
    const el = contRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
      zoomA(estado.current.escala * factor, relativo(e.clientX, e.clientY));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomA]);

  const distancia = (t: React.TouchList) =>
    Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

  const contenedorProps = {
    ref: contRef,
    style: { touchAction: "none" } as React.CSSProperties,
    onDoubleClick: (e: React.MouseEvent) => {
      e.stopPropagation();
      alternar(e.clientX, e.clientY);
    },
    onMouseDown: (e: React.MouseEvent) => {
      e.stopPropagation();
      arrastro.current = false;
      if (estado.current.escala <= 1 || e.button !== 0) return;
      e.preventDefault();
      gesto.current = {
        ...gesto.current,
        tipo: "pan",
        x: e.clientX,
        y: e.clientY,
        px: estado.current.x,
        py: estado.current.y,
      };
      setInteractuando(true);
      const mover = (ev: MouseEvent) => {
        const dx = ev.clientX - gesto.current.x;
        const dy = ev.clientY - gesto.current.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) arrastro.current = true;
        setPos({ x: gesto.current.px + dx, y: gesto.current.py + dy });
      };
      const soltar = () => {
        gesto.current.tipo = null;
        setInteractuando(false);
        window.removeEventListener("mousemove", mover);
        window.removeEventListener("mouseup", soltar);
      };
      window.addEventListener("mousemove", mover);
      window.addEventListener("mouseup", soltar);
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (arrastro.current) {
        e.stopPropagation();
        arrastro.current = false;
      }
    },
    onTouchStart: (e: React.TouchEvent) => {
      e.stopPropagation();
      arrastro.current = false;
      const t = e.touches;
      if (t.length === 2) {
        const r = relativo(
          (t[0].clientX + t[1].clientX) / 2,
          (t[0].clientY + t[1].clientY) / 2,
        );
        gesto.current = {
          ...gesto.current,
          tipo: "pinch",
          dist: distancia(t),
          escala: estado.current.escala,
          x: r.x,
          y: r.y,
          px: estado.current.x,
          py: estado.current.y,
        };
        setInteractuando(true);
      } else if (t.length === 1) {
        gesto.current = {
          ...gesto.current,
          tipo: estado.current.escala > 1 ? "pan" : "swipe",
          x: t[0].clientX,
          y: t[0].clientY,
          px: estado.current.x,
          py: estado.current.y,
        };
        setInteractuando(estado.current.escala > 1);
      }
    },
    onTouchMove: (e: React.TouchEvent) => {
      const g = gesto.current;
      const t = e.touches;
      if (g.tipo === "pinch" && t.length === 2) {
        arrastro.current = true;
        const s2 = clamp(g.escala * (distancia(t) / g.dist), MIN, MAX);
        const k = s2 / g.escala;
        setEscala(s2);
        setPos({ x: g.x - (g.x - g.px) * k, y: g.y - (g.y - g.py) * k });
      } else if (g.tipo === "pan" && t.length === 1) {
        const dx = t[0].clientX - g.x;
        const dy = t[0].clientY - g.y;
        if (Math.abs(dx) + Math.abs(dy) > 5) arrastro.current = true;
        setPos({ x: g.px + dx, y: g.py + dy });
      }
    },
    onTouchEnd: (e: React.TouchEvent) => {
      e.stopPropagation();
      const g = gesto.current;
      const fin = e.changedTouches[0];
      if (g.tipo === "pinch") {
        if (e.touches.length === 0) {
          g.tipo = null;
          setInteractuando(false);
        }
        if (estado.current.escala <= 1.02) reset();
        return;
      }
      setInteractuando(false);
      const dx = fin ? fin.clientX - g.x : 0;
      const dy = fin ? fin.clientY - g.y : 0;
      const tipo = g.tipo;
      g.tipo = null;
      if (
        tipo === "swipe" &&
        Math.abs(dx) > 50 &&
        Math.abs(dx) > Math.abs(dy)
      ) {
        arrastro.current = true;
        onSwipe?.(dx > 0 ? -1 : 1);
        return;
      }
      // Doble toque: alterna zoom.
      if (fin && Math.abs(dx) < 10 && Math.abs(dy) < 10) {
        const ahora = Date.now();
        if (ahora - g.ultimoToque < 300) {
          e.preventDefault(); // evita el clic sintético que cerraría el visor
          alternar(fin.clientX, fin.clientY);
          g.ultimoToque = 0;
        } else {
          g.ultimoToque = ahora;
        }
      }
    },
  };

  const imagenStyle: React.CSSProperties = {
    transform: `translate(${pos.x}px, ${pos.y}px) scale(${escala})`,
    transition: interactuando ? "none" : "transform 0.15s ease-out",
    cursor: escala > 1 ? (interactuando ? "grabbing" : "grab") : "zoom-in",
  };

  return {
    escala,
    acercar,
    alejar,
    reset,
    contenedorProps,
    imagenStyle,
    ampliada: escala > 1,
  };
}
