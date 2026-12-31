import { Injectable } from '@nestjs/common';
import type { ResultadoReparto } from '@coherencia/motor';
import { cent, esSi } from '../cifrado/valores.ts';
import { PrismaService } from '../comun/prisma.service.ts';
import type { Usuario } from '../generado/client.ts';
import { Almacen } from '../patrimonio/almacen.ts';

/**
 * Copia de los datos de una persona (arts. 15 y 20 RGPD): solo los suyos, sin nombres ni respuestas de los demás.
 * De un borrador que no coordina no sale nada que la app todavía no le enseñe.
 */
@Injectable()
export class DatosService {
  constructor(private readonly prisma: PrismaService, private readonly almacen: Almacen) {}

  async de(u: Usuario) {
    const [sesiones, participaciones] = await Promise.all([
      this.prisma.sesion.findMany({ where: { usuarioId: u.id }, select: { dispositivo: true, creadoEn: true, usadaEn: true } }),
      this.prisma.participante.findMany({ where: { usuarioId: u.id }, include: { proceso: true }, orderBy: { creadoEn: 'asc' } }),
    ]);
    return {
      generadoEn: new Date().toISOString(),
      cuenta: { nombre: u.nombre, correo: u.email, idioma: u.idioma, creadaEn: u.creadoEn, creaHerencias: u.creaHerencias, novedadesVistasEn: u.novedadesVistasEn, foto: u.fotoClave && `data:image/jpeg;base64,${(await this.almacen.leer(u.fotoClave)).toString('base64')}` },
      sesiones,
      herencias: await Promise.all(participaciones.map(async (p) => {
        const base = { nombre: p.proceso.nombre, fase: p.proceso.fase, miNombre: p.nombre, miCorreo: p.email, miPapel: p.rol };
        if (p.rol !== 'COORDINADOR' && p.proceso.fase === 'BORRADOR') return base;
        const mio = { participanteId: p.id };
        // Lo anterior es de quien usaba antes ese acceso y eliminó su cuenta
        const desde = { gte: p.accesoDesde ?? new Date(0) };
        const [cuotas, condiciones, envios, alegaciones, pasos, respuestas, comentarios, compartir, aceptaciones, intercambios, necesariaEn, propuestas, actividad, enviados] = await Promise.all([
          this.prisma.cuota.findMany({ where: mio, select: { num: true, den: true, herencia: { select: { nombre: true } } } }),
          this.prisma.condicion.findMany({ where: mio, select: { tipo: true, importeCent: true, clausula: true, herencia: { select: { nombre: true } } } }),
          this.prisma.envioPreferencias.findMany({
            where: { ...mio, creadoEn: desde },
            select: { aportacionMaxCent: true, enviadoEn: true, preferencias: { select: { bien: { select: { nombre: true } }, nivel: true, puntos: true, compartiria: true, motivo: true, motivoCompartido: true } } },
          }),
          this.prisma.alegacion.findMany({ where: { autorId: p.id, creadoEn: desde }, select: { asunto: true, sobre: true, texto: true, valorCent: true, estado: true, resultado: true, abierta: true, creadoEn: true, documentos: { select: { nombre: true } } } }),
          this.prisma.alegacionPaso.findMany({ where: { autorId: p.id, creadoEn: desde }, select: { tipo: true, texto: true, creadoEn: true, alegacion: { select: { sobre: true } } } }),
          this.prisma.acuerdoParte.findMany({ where: { ...mio, OR: [{ respondidoEn: null }, { respondidoEn: desde }] }, select: { respuesta: true, motivo: true, respondidoEn: true, acuerdo: { select: { propuesta: true } } } }),
          this.prisma.comentario.findMany({ where: { autorId: p.id, creadoEn: desde }, select: { tipo: true, texto: true, creadoEn: true, bien: { select: { nombre: true } } } }),
          this.prisma.respuestaCompartir.findMany({ where: { ...mio, acepta: { not: null }, actualizadoEn: desde }, select: { num: true, den: true, acepta: true, oferta: { select: { bien: { select: { nombre: true } } } } } }),
          this.prisma.aceptacion.findMany({ where: { ...mio, creadoEn: desde }, select: { decision: true, conformes: true, creadoEn: true, propuesta: { select: { numero: true } } }, orderBy: { orden: 'asc' } }),
          this.prisma.intercambio.findMany({ where: { OR: [{ deId: p.id }, { conId: p.id }], creadoEn: desde }, select: { deId: true, da: true, recibe: true, estado: true, creadoEn: true } }),
          this.prisma.conformidadNecesaria.findMany({ where: mio, select: { herencia: { select: { nombre: true } } } }),
          this.prisma.propuesta.findMany({ where: { procesoId: p.procesoId, publicadaEn: { not: null } }, select: { numero: true, publicadaEn: true, resultado: true }, orderBy: { numero: 'asc' } }),
          this.prisma.evento.findMany({ where: { procesoId: p.procesoId, actorId: p.id, creadoEn: desde }, select: { accion: true, creadoEn: true }, orderBy: { creadoEn: 'asc' } }),
          this.prisma.mensaje.findMany({ where: { autorId: p.id, creadoEn: desde }, select: { texto: true, creadoEn: true, herencia: { select: { nombre: true } } }, orderBy: { n: 'asc' } }),
        ]);
        return {
          ...base,
          inventarioVistoEn: p.inventarioVistoEn,
          cuotas: cuotas.map((c) => ({ herencia: c.herencia.nombre, cuota: `${c.num}/${c.den}` })),
          condiciones: condiciones.map((c) => ({ herencia: c.herencia.nombre, tipo: c.tipo, importeCent: cent(c.importeCent), clausula: c.clausula })),
          preferencias: envios.map((e) => ({ aportacionMaxCent: cent(e.aportacionMaxCent), enviadoEn: e.enviadoEn, bienes: e.preferencias.map(({ bien, ...x }) => ({ bien: bien.nombre, ...x, puntos: Number(x.puntos), compartiria: esSi(x.compartiria) })) })),
          alegaciones: alegaciones.map(({ documentos, ...x }) => ({ ...x, valorCent: cent(x.valorCent), documentos: documentos.map((d) => d.nombre) })),
          mensajes: pasos.map(({ alegacion, ...x }) => ({ sobre: alegacion.sobre, ...x })),
          conversaciones: enviados.map(({ herencia, ...x }) => ({ para: herencia ? `Grupo: ${herencia.nombre}` : 'Una persona', ...x })),
          acuerdos: respuestas.map(({ acuerdo, ...x }) => ({ propuesta: acuerdo.propuesta, ...x })),
          comentarios: comentarios.map(({ bien, ...x }) => ({ bien: bien.nombre, ...x })),
          compartir: compartir.map(({ oferta, ...x }) => ({ bien: oferta.bien.nombre, ...x, acepta: esSi(x.acepta!) })),
          acuerdoNecesarioEn: necesariaEn.map((x) => x.herencia.nombre),
          respuestasAPropuestas: aceptaciones.map(({ propuesta, ...x }) => ({ version: propuesta.numero, ...x })),
          intercambios: intercambios.map(({ deId, ...x }) => ({ loPropuse: deId === p.id, ...x })),
          propuestas: propuestas.flatMap(({ numero, publicadaEn, resultado }) => {
            const s = (JSON.parse(resultado) as ResultadoReparto).saldos.find((x) => x.personaId === p.id);
            return s ? [{ version: numero, publicadaEn, parteCent: s.parteCent, valorBienesCent: s.valorBienesCent, importeCent: s.importeCent, explicacion: s.explicacion }] : [];
          }),
          actividad,
        };
      })),
    };
  }
}
