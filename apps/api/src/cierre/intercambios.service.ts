import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { FASES_DE_ACUERDO, type Intercambio as Salida, type ProponerIntercambio, type Prueba } from '@coherencia/comun';
import { conflicto } from '../comun/errores.ts';
import type { Acceso } from '../comun/permisos.ts';
import { PrismaService, type Tx } from '../comun/prisma.service.ts';
import type { Prisma } from '../generado/client.ts';
import { herenciasVisibles } from '../patrimonio/visibilidad.ts';
import { registrar } from '../procesos/eventos.ts';
import { FasesService } from '../procesos/fases.service.ts';
import { type Cambio, CambiosService } from '../propuesta/cambios.service.ts';
import { decidePor } from '../propuesta/pendiente.ts';
import { propuestaVigente, type Vigente } from './estado.ts';

const CON_NOMBRES = { de: { select: { id: true, nombre: true } }, con: { select: { id: true, nombre: true } } } satisfies Prisma.IntercambioInclude;
type Guardado = Prisma.IntercambioGetPayload<{ include: typeof CON_NOMBRES }>;
const cambiosDe = (x: { deId: string; conId: string; da: string[]; recibe: string[] }): Cambio[] => [
  ...x.da.map((bienId) => ({ bienId, participanteId: x.conId })),
  ...x.recibe.map((bienId) => ({ bienId, participanteId: x.deId })),
];

/** Dos personas se cambian bienes de la propuesta. Nadie más lo sabe hasta que las dos están de acuerdo. */
@Injectable()
export class IntercambiosService {
  constructor(private readonly prisma: PrismaService, private readonly fases: FasesService, private readonly cambios: CambiosService) {}

  private persona(a: Acceso) {
    const id = a.yo.rol === 'OBSERVADOR' ? null : decidePor(a.yo);
    if (!id) throw new ForbiddenException('No puedes hacer este cambio');
    return id;
  }
  private async vigente(tx: Tx, a: Acceso) {
    await this.fases.exigir(tx, a.proceso.id, ...FASES_DE_ACUERDO);
    const p = await propuestaVigente(tx, a.proceso);
    if (!p) throw conflicto('SIN_PROPUESTA', 'Ahora no hay una propuesta vigente.');
    return p;
  }

  async lista(a: Acceso, p: Vigente, ve: ReadonlySet<string>): Promise<Salida[]> {
    const yo = a.yo.rol === 'OBSERVADOR' ? null : decidePor(a.yo);
    const xs = await this.prisma.intercambio.findMany({ where: { propuestaId: p.id, estado: { in: ['PENDIENTE', 'ACEPTADO', 'DESCARTADO'] } }, include: CON_NOMBRES, orderBy: { creadoEn: 'asc' } });
    const parte = (x: Guardado) => x.deId === yo || x.conId === yo;
    const nombre = new Map((p.inventarioVersion.contenido as unknown as { bienes: { id: string; nombre: string }[] }).bienes.map((b) => [b.id, b.nombre]));
    const bienes = (ids: string[]) => ids.map((id) => ({ id, nombre: nombre.get(id)! }));
    return Promise.all(xs.filter((x) => parte(x) || (a.coordina && x.estado === 'ACEPTADO')).map(async (x) => ({
      id: x.id, de: x.de, con: x.con, da: bienes(x.da), recibe: bienes(x.recibe), estado: x.estado as Salida['estado'],
      esMio: x.deId === yo, meToca: x.conId === yo && x.estado === 'PENDIENTE',
      prueba: parte(x) && x.estado !== 'DESCARTADO' ? await this.cambios.probar(this.prisma, p, cambiosDe(x), ve, [x.deId, x.conId]) : null,
    })));
  }

  /** Comprueba que cada bien es de quien dice entregarlo, que las dos personas lo pueden ver y qué cambiaría. */
  private async preparar(tx: Tx, a: Acceso, p: Vigente, d: ProponerIntercambio): Promise<{ deId: string; prueba: Prueba; da: string[]; recibe: string[] }> {
    const deId = this.persona(a);
    const ve = await herenciasVisibles(tx, a);
    if (d.conId === deId) throw new NotFoundException();
    const partes = (await this.cambios.probar(tx, p, [], ve)).antes;
    const suyos = (id: string) => partes.find((x) => x.participanteId === id)?.bienes.filter((b) => !b.fijo && !b.aparte).map((b) => b.id) ?? [];
    if (d.da.some((x) => !suyos(deId).includes(x)) || d.recibe.some((x) => !suyos(d.conId).includes(x))) throw new NotFoundException();
    const prueba = await this.cambios.probar(tx, p, cambiosDe({ ...d, deId }), ve, [deId, d.conId]);
    // Con los que van juntos, aunque no los marcara
    const pasan = (de: string, a_: string) => prueba.despues.find((x) => x.participanteId === a_)!.bienes.map((b) => b.id).filter((id) => suyos(de).includes(id));
    return { deId, prueba, da: pasan(deId, d.conId), recibe: pasan(d.conId, deId) };
  }

  async probar(a: Acceso, d: ProponerIntercambio): Promise<Prueba> {
    const p = await propuestaVigente(this.prisma, a.proceso);
    if (!p) throw conflicto('SIN_PROPUESTA', 'Ahora no hay una propuesta vigente.');
    return (await this.preparar(this.prisma, a, p, d)).prueba;
  }

  private async libres(tx: Tx, propuestaId: string, bienes: string[]) {
    if (await tx.intercambio.count({ where: { propuestaId, estado: 'ACEPTADO', OR: [{ da: { hasSome: bienes } }, { recibe: { hasSome: bienes } }] } }))
      throw conflicto('YA_ACORDADO', 'Alguno de esos bienes ya está en otro intercambio acordado.');
  }

  /** Devuelve con quién, para avisarle. */
  async proponer(a: Acceso, d: ProponerIntercambio) {
    return this.prisma.$transaction(async (tx) => {
      const p = await this.vigente(tx, a);
      const { deId, prueba, da, recibe } = await this.preparar(tx, a, p, d);
      if (!prueba.posible) throw conflicto('NO_POSIBLE', 'Ese cambio no se puede hacer: lo impide una condición o alguien no hereda ahí.');
      await this.libres(tx, p.id, [...da, ...recibe]);
      const entreEllas = [{ deId, conId: d.conId }, { deId: d.conId, conId: deId }];
      if (await tx.intercambio.count({ where: { propuestaId: p.id, estado: 'PENDIENTE', OR: entreEllas } })) throw conflicto('YA_HAY_UNO', 'Ya tenéis un intercambio pendiente de respuesta.');
      return tx.intercambio.create({ data: { propuestaId: p.id, deId, conId: d.conId, da, recibe }, select: { id: true, conId: true } });
    });
  }

  private async pendiente(tx: Tx, a: Acceso, id: string, lado: 'deId' | 'conId') {
    const yo = this.persona(a);
    const p = await this.vigente(tx, a);
    const x = await tx.intercambio.findFirst({ where: { id, propuestaId: p.id, [lado]: yo } });
    if (!x) throw new NotFoundException();
    if (x.estado !== 'PENDIENTE') throw conflicto('NO_AHORA', 'Este intercambio ya tiene respuesta.');
    return x;
  }

  async responder(a: Acceso, id: string, acepta: boolean) {
    return this.prisma.$transaction(async (tx) => {
      const x = await this.pendiente(tx, a, id, 'conId');
      if (acepta) await this.libres(tx, x.propuestaId, [...x.da, ...x.recibe]);
      await tx.intercambio.update({ where: { id }, data: { estado: acepta ? 'ACEPTADO' : 'DESCARTADO', respondidoEn: new Date() } });
      // Un «no» solo lo saben las dos personas
      if (acepta) await registrar(tx, a.proceso.id, a.yo.id, 'INTERCAMBIO_ACORDADO', {}, true);
      return x.deId;
    });
  }

  async retirar(a: Acceso, id: string) {
    await this.prisma.$transaction(async (tx) => {
      await this.pendiente(tx, a, id, 'deId');
      await tx.intercambio.update({ where: { id }, data: { estado: 'RETIRADO' } });
    });
  }

  /** Quien coordina recoge todos los acordados en una versión nueva. No elige cuáles: así no hay favoritos. */
  async incorporar(a: Acceso) {
    await this.prisma.$transaction(async (tx) => {
      const p = await this.vigente(tx, a);
      const xs = await tx.intercambio.findMany({ where: { propuestaId: p.id, estado: 'ACEPTADO' }, include: CON_NOMBRES, orderBy: { creadoEn: 'asc' } });
      if (!xs.length) throw conflicto('NADA_QUE_INCORPORAR', 'No hay intercambios acordados.');
      await this.cambios.publicar(tx, a, p, xs.flatMap(cambiosDe), `Recoge lo que han acordado intercambiar ${xs.map((x) => `${x.de.nombre} y ${x.con.nombre}`).join('; ')}.`);
      await tx.intercambio.updateMany({ where: { id: { in: xs.map((x) => x.id) } }, data: { estado: 'INCORPORADO' } });
    });
  }
}
