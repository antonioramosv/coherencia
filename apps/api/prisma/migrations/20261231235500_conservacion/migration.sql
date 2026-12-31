-- AlterTable
ALTER TABLE "proceso" ADD COLUMN     "avisos_borrado" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "borrar_el" TIMESTAMPTZ,
ADD COLUMN     "cerrado_en" TIMESTAMPTZ,
ADD COLUMN     "conservar_meses" INTEGER DEFAULT 12;

ALTER TABLE "proceso" ADD CONSTRAINT "conservar_meses_valido" CHECK ("conservar_meses" > 0);
-- Solo caduca lo cerrado: un reparto en marcha no se borra nunca solo
ALTER TABLE "proceso" ADD CONSTRAINT "borrar_solo_cerrado" CHECK ("borrar_el" IS NULL OR ("fase" = 'CERRADO' AND "cerrado_en" IS NOT NULL));

UPDATE "proceso" p SET "cerrado_en" = e.fecha, "borrar_el" = e.fecha + interval '12 months'
FROM (SELECT "proceso_id", max("creado_en") AS fecha FROM "evento" WHERE "accion" = 'PROCESO_CERRADO' GROUP BY 1) e
WHERE e."proceso_id" = p."id" AND p."fase" = 'CERRADO';
