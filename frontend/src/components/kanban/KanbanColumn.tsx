import { useState } from 'react';
import type { WorkItem, WorkItemStatus } from '../../types/work-item';
import { KanbanCard } from './KanbanCard';

export function KanbanColumn({
  status,
  label,
  items,
  onDragStart,
  onDrop,
  onCardClick,
  canDrag = true,
  showQaFlag = false,
  className = '',
}: {
  status: WorkItemStatus;
  label: string;
  items: WorkItem[];
  onDragStart: (e: React.DragEvent, item: WorkItem) => void;
  onDrop: (status: WorkItemStatus) => void;
  onCardClick: (item: WorkItem) => void;
  // false para el perfil QA: ve el avance pero no mueve tarjetas.
  canDrag?: boolean;
  // Marca las tarjetas tildadas "Visible para QA" (para el equipo, no para QA).
  showQaFlag?: boolean;
  // Clases extra (en celular se ocultan las columnas que no estan seleccionadas).
  className?: string;
}) {
  const [isOver, setIsOver] = useState(false);
  // Como en Gestion Activa: una columna sin tarjetas se compacta para no ocupar lugar. En
  // escritorio queda una franja angosta con el nombre en vertical (se puede seguir soltando
  // una tarjeta encima); en celular se ve una columna por vez, asi que ahi no cambia.
  const empty = items.length === 0;

  return (
    <div
      onDragOver={(e) => {
        if (!canDrag) return;
        e.preventDefault();
        setIsOver(true);
      }}
      onDragLeave={() => setIsOver(false)}
      onDrop={() => {
        setIsOver(false);
        onDrop(status);
      }}
      title={empty ? `${label}: sin tareas` : undefined}
      className={`flex w-full shrink-0 flex-col rounded-xl border bg-slate-100/60 p-3 transition-colors ${
        empty ? 'md:w-12 md:items-center md:px-1' : 'md:w-[380px]'
      } ${isOver ? 'border-brand-400 bg-brand-50' : 'border-slate-200'} ${className}`}
    >
      {empty && (
        <div className="hidden flex-col items-center gap-3 md:flex">
          <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-slate-400 shadow-sm">
            0
          </span>
          <h3 className="text-sm font-semibold whitespace-nowrap text-slate-500 [writing-mode:vertical-rl]">
            {label}
          </h3>
        </div>
      )}
      <div className={`mb-3 flex items-center justify-between px-1 ${empty ? 'md:hidden' : ''}`}>
        <h3 className="text-sm font-semibold text-slate-700">{label}</h3>
        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-slate-500 shadow-sm">
          {items.length}
        </span>
      </div>
      <div className={`flex flex-1 flex-col gap-2 overflow-y-auto ${empty ? 'md:hidden' : ''}`}>
        {items.map((item) => (
          <KanbanCard
            key={item.id}
            item={item}
            onDragStart={onDragStart}
            onClick={onCardClick}
            draggable={canDrag}
            showQaFlag={showQaFlag}
          />
        ))}
        {empty && <p className="px-1 text-xs text-slate-400">Sin tareas</p>}
      </div>
    </div>
  );
}
