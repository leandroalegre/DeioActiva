import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma, WorkItemStatus } from '@prisma/client';
import { PrismaService } from '../common/prisma/prisma.service';
import { AuthenticatedUser } from '../auth/types/authenticated-user.type';
import { isQaRestricted } from '../common/constants/roles.constant';

/**
 * Un usuario QA (ver isQaRestricted) solo ve las tarjetas que cargo y las que tienen el tilde
 * "Visible para QA". Para el resto responde 404, igual que si la tarea no existiera, asi no
 * se filtra que existe. Se usa en tareas, checklist, imagenes y comentarios.
 */
export function qaVisibilityWhere(user: { id: string }): Prisma.WorkItemWhereInput {
  return { OR: [{ createdById: user.id }, { visibleToQa: true }] };
}

export function isVisibleToQaUser(
  workItem: { createdById: string; visibleToQa: boolean },
  user: { id: string },
): boolean {
  return workItem.createdById === user.id || workItem.visibleToQa;
}

export async function assertWorkItemVisible(
  prisma: PrismaService,
  workItemId: string,
  user: AuthenticatedUser,
): Promise<void> {
  const where = isQaRestricted(user)
    ? { id: workItemId, ...qaVisibilityWhere(user) }
    : { id: workItemId };
  const exists = await prisma.workItem.count({ where });
  if (!exists) throw new NotFoundException('Tarea no encontrada');
}

// Estados "sin tomar" de un reporte: nadie del equipo empezo a trabajarlo todavia. Son los
// mismos que cuenta el resumen del tablero QA (QaProgressSummary) como "Sin tomar".
export const QA_UNTAKEN_STATUSES: WorkItemStatus[] = [
  WorkItemStatus.QA_REPORT,
  WorkItemStatus.PENDING,
];

/**
 * Un usuario QA puede editar o eliminar un reporte solo si lo cargo el y sigue sin tomar.
 * Una tarjeta ajena (aunque sea "Visible para QA") o ya tomada por el equipo responde 403.
 */
export function assertQaCanModify(
  workItem: { createdById: string; status: WorkItemStatus },
  user: { id: string },
): void {
  if (workItem.createdById !== user.id) {
    throw new ForbiddenException('Solo podés modificar los reportes que cargaste vos');
  }
  if (!QA_UNTAKEN_STATUSES.includes(workItem.status)) {
    throw new ForbiddenException(
      'El equipo ya tomó este reporte: no se puede editar ni eliminar. Dejá un comentario.',
    );
  }
}
