-- Alegaciones y acuerdos, con historia que no se puede cambiar

BEGIN;

-- CreateEnum
CREATE TYPE "asunto" AS ENUM ('BIEN_QUE_FALTA', 'BIEN_QUE_SOBRA', 'DATOS', 'VALOR', 'DEUDA', 'PERSONAS', 'TESTAMENTO', 'REPARTO', 'OTRO');

-- CreateEnum
CREATE TYPE "estado_alegacion" AS ENUM ('ABIERTA', 'RESPONDIDA', 'EN_ACUERDO', 'RESUELTA', 'RETIRADA');

-- CreateEnum
CREATE TYPE "resultado_alegacion" AS ENUM ('ACEPTADA', 'ACEPTADA_EN_PARTE', 'RECHAZADA', 'ACORDADA', 'SIN_ACUERDO');

-- CreateEnum
CREATE TYPE "tipo_paso" AS ENUM ('MENSAJE', 'DOCUMENTO', 'APERTURA', 'RESPUESTA', 'CONFORME', 'NO_CONFORME', 'ACUERDO_LANZADO', 'ACUERDO_ALCANZADO', 'ACUERDO_NO_ALCANZADO', 'CONSTANCIA', 'APLICADA', 'RETIRADA');

-- CreateEnum
CREATE TYPE "estado_acuerdo" AS ENUM ('ABIERTO', 'ALCANZADO', 'NO_ALCANZADO');

-- CreateEnum
CREATE TYPE "respuesta_acuerdo" AS ENUM ('CONFORME', 'NO_CONFORME');

-- AlterTable
ALTER TABLE "adjunto" ADD COLUMN     "alegacion_id" UUID;

-- CreateTable
CREATE TABLE "alegacion" (
    "id" UUID NOT NULL,
    "proceso_id" UUID NOT NULL,
    "autor_id" UUID NOT NULL,
    "asunto" "asunto" NOT NULL,
    "bien_id" UUID,
    "sobre" TEXT NOT NULL,
    "herencias" UUID[],
    "fase" "fase" NOT NULL,
    "texto" TEXT NOT NULL,
    "valor_cent" BIGINT,
    "valor_antes_cent" BIGINT,
    "abierta" BOOLEAN NOT NULL DEFAULT false,
    "estado" "estado_alegacion" NOT NULL DEFAULT 'ABIERTA',
    "resultado" "resultado_alegacion",
    "por_aplicar" BOOLEAN NOT NULL DEFAULT false,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "alegacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alegacion_paso" (
    "id" UUID NOT NULL,
    "alegacion_id" UUID NOT NULL,
    "autor_id" UUID NOT NULL,
    "tipo" "tipo_paso" NOT NULL,
    "resultado" "resultado_alegacion",
    "texto" TEXT,
    "reservado" BOOLEAN NOT NULL,
    "valor_cent" BIGINT,
    "orden" SERIAL NOT NULL,
    "acuerdo_id" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alegacion_paso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "acuerdo" (
    "id" UUID NOT NULL,
    "alegacion_id" UUID NOT NULL,
    "lanzado_por_id" UUID NOT NULL,
    "propuesta" TEXT NOT NULL,
    "estado" "estado_acuerdo" NOT NULL DEFAULT 'ABIERTO',
    "plazo" TIMESTAMPTZ NOT NULL,
    "cerrado_en" TIMESTAMPTZ,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "acuerdo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "acuerdo_parte" (
    "id" UUID NOT NULL,
    "acuerdo_id" UUID NOT NULL,
    "participante_id" UUID NOT NULL,
    "visto_en" TIMESTAMPTZ,
    "respuesta" "respuesta_acuerdo",
    "motivo" TEXT,
    "respondido_por_id" UUID,
    "respondido_en" TIMESTAMPTZ,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "acuerdo_parte_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "alegacion_proceso_id_idx" ON "alegacion"("proceso_id");

-- CreateIndex
CREATE INDEX "alegacion_paso_alegacion_id_orden_idx" ON "alegacion_paso"("alegacion_id", "orden");

-- CreateIndex
CREATE INDEX "acuerdo_alegacion_id_idx" ON "acuerdo"("alegacion_id");

-- CreateIndex
CREATE UNIQUE INDEX "acuerdo_parte_acuerdo_id_participante_id_key" ON "acuerdo_parte"("acuerdo_id", "participante_id");

-- CreateIndex
CREATE INDEX "adjunto_alegacion_id_idx" ON "adjunto"("alegacion_id");

-- AddForeignKey
ALTER TABLE "adjunto" ADD CONSTRAINT "adjunto_alegacion_id_fkey" FOREIGN KEY ("alegacion_id") REFERENCES "alegacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alegacion" ADD CONSTRAINT "alegacion_proceso_id_fkey" FOREIGN KEY ("proceso_id") REFERENCES "proceso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alegacion" ADD CONSTRAINT "alegacion_autor_id_fkey" FOREIGN KEY ("autor_id") REFERENCES "participante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alegacion" ADD CONSTRAINT "alegacion_bien_id_fkey" FOREIGN KEY ("bien_id") REFERENCES "bien"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alegacion_paso" ADD CONSTRAINT "alegacion_paso_alegacion_id_fkey" FOREIGN KEY ("alegacion_id") REFERENCES "alegacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alegacion_paso" ADD CONSTRAINT "alegacion_paso_autor_id_fkey" FOREIGN KEY ("autor_id") REFERENCES "participante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "acuerdo" ADD CONSTRAINT "acuerdo_alegacion_id_fkey" FOREIGN KEY ("alegacion_id") REFERENCES "alegacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "acuerdo" ADD CONSTRAINT "acuerdo_lanzado_por_id_fkey" FOREIGN KEY ("lanzado_por_id") REFERENCES "participante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "acuerdo_parte" ADD CONSTRAINT "acuerdo_parte_acuerdo_id_fkey" FOREIGN KEY ("acuerdo_id") REFERENCES "acuerdo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "acuerdo_parte" ADD CONSTRAINT "acuerdo_parte_participante_id_fkey" FOREIGN KEY ("participante_id") REFERENCES "participante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "acuerdo_parte" ADD CONSTRAINT "acuerdo_parte_respondido_por_id_fkey" FOREIGN KEY ("respondido_por_id") REFERENCES "participante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Los avisos que hubiera pasan a ser alegaciones, con su respuesta como primer paso
INSERT INTO "alegacion" ("id", "proceso_id", "autor_id", "asunto", "bien_id", "sobre", "herencias", "fase", "texto", "abierta", "estado", "creado_en", "actualizado_en")
SELECT c."id", c."proceso_id", c."autor_id",
  (CASE c."tipo" WHEN 'BIEN_QUE_FALTA' THEN 'BIEN_QUE_FALTA' WHEN 'VALOR_CUESTIONADO' THEN 'VALOR' ELSE 'TESTAMENTO' END)::"asunto",
  c."bien_id", COALESCE(b."nombre", h."nombres"), COALESCE(bh."ids", h."ids"), 'INVENTARIO', c."texto",
  -- El de un bien que falta era reservado; los demás ya los veían todos
  c."bien_id" IS NOT NULL,
  (CASE WHEN c."resuelto_en" IS NULL THEN 'ABIERTA' ELSE 'RESUELTA' END)::"estado_alegacion", c."creado_en", c."actualizado_en"
FROM "comentario" c
LEFT JOIN "bien" b ON b."id" = c."bien_id"
LEFT JOIN LATERAL (SELECT array_agg(x."herencia_id") AS "ids" FROM "bien_herencia" x WHERE x."bien_id" = c."bien_id") bh ON true
JOIN "participante" p ON p."id" = c."autor_id"
JOIN LATERAL (
  SELECT array_agg(x."id") AS "ids", string_agg(x."nombre", ', ' ORDER BY x."creado_en") AS "nombres" FROM "herencia" x
  WHERE x."proceso_id" = c."proceso_id"
    AND (p."rol" = 'COORDINADOR' OR EXISTS (SELECT 1 FROM "cuota" q WHERE q."herencia_id" = x."id" AND q."participante_id" = COALESCE(p."representa_a_id", p."id")))
) h ON true
WHERE c."tipo" IN ('BIEN_QUE_FALTA', 'VALOR_CUESTIONADO', 'CONDICION_CUESTIONADA');
INSERT INTO "alegacion_paso" ("id", "alegacion_id", "autor_id", "tipo", "texto", "reservado", "creado_en", "actualizado_en")
SELECT gen_random_uuid(), c."id", COALESCE(c."resuelto_por_id", c."autor_id"), 'RESPUESTA', c."respuesta", c."bien_id" IS NULL, c."resuelto_en", c."resuelto_en"
FROM "comentario" c WHERE c."tipo" IN ('BIEN_QUE_FALTA', 'VALOR_CUESTIONADO', 'CONDICION_CUESTIONADA') AND c."resuelto_en" IS NOT NULL;
DELETE FROM "comentario" WHERE "tipo" IN ('BIEN_QUE_FALTA', 'VALOR_CUESTIONADO', 'CONDICION_CUESTIONADA');

-- AlterEnum
ALTER TABLE "comentario" DROP CONSTRAINT "comentario_con_bien";
CREATE TYPE "tipo_comentario_new" AS ENUM ('COMENTARIO', 'RECUERDO');
ALTER TABLE "comentario" ALTER COLUMN "tipo" TYPE "tipo_comentario_new" USING ("tipo"::text::"tipo_comentario_new");
ALTER TYPE "tipo_comentario" RENAME TO "tipo_comentario_old";
ALTER TYPE "tipo_comentario_new" RENAME TO "tipo_comentario";
DROP TYPE "public"."tipo_comentario_old";

-- AlterTable
ALTER TABLE "comentario" DROP COLUMN "respuesta",
DROP COLUMN "resuelto_en",
DROP COLUMN "resuelto_por_id",
ALTER COLUMN "bien_id" SET NOT NULL;

ALTER TABLE "adjunto" DROP CONSTRAINT "adjunto_de_un_solo_sitio";
ALTER TABLE "adjunto" ADD CONSTRAINT "adjunto_de_un_solo_sitio" CHECK (num_nonnulls("bien_id", "herencia_id", "alegacion_id") = 1 AND ("bien_id" IS NOT NULL OR "tipo" = 'DOCUMENTO'));
ALTER TABLE "alegacion" ADD CONSTRAINT "alegacion_con_herencia" CHECK (cardinality("herencias") > 0);
ALTER TABLE "acuerdo_parte" ADD CONSTRAINT "respuesta_completa" CHECK (num_nonnulls("respuesta", "respondido_por_id", "respondido_en") IN (0, 3));
-- Un solo acuerdo abierto por alegación
CREATE UNIQUE INDEX "un_acuerdo_abierto" ON "acuerdo"("alegacion_id") WHERE "estado" = 'ABIERTO';

-- Garantías: lo escrito no se cambia ni se borra, y lo abierto no se vuelve a reservar
CREATE FUNCTION "historia_inmutable"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'La historia de una alegación no se puede cambiar ni borrar';
END $$;
CREATE TRIGGER "alegacion_paso_inmutable" BEFORE UPDATE OR DELETE ON "alegacion_paso" FOR EACH ROW EXECUTE FUNCTION "historia_inmutable"();
CREATE TRIGGER "alegacion_paso_no_truncar" BEFORE TRUNCATE ON "alegacion_paso" FOR EACH STATEMENT EXECUTE FUNCTION "historia_inmutable"();
CREATE TRIGGER "alegacion_no_borrar" BEFORE DELETE ON "alegacion" FOR EACH ROW EXECUTE FUNCTION "historia_inmutable"();
CREATE TRIGGER "alegacion_no_truncar" BEFORE TRUNCATE ON "alegacion" FOR EACH STATEMENT EXECUTE FUNCTION "historia_inmutable"();
CREATE TRIGGER "alegacion_fija" BEFORE UPDATE ON "alegacion" FOR EACH ROW WHEN (
  (OLD."proceso_id", OLD."autor_id", OLD."asunto", OLD."sobre", OLD."herencias", OLD."fase", OLD."texto", OLD."valor_cent", OLD."valor_antes_cent", OLD."creado_en")
    IS DISTINCT FROM (NEW."proceso_id", NEW."autor_id", NEW."asunto", NEW."sobre", NEW."herencias", NEW."fase", NEW."texto", NEW."valor_cent", NEW."valor_antes_cent", NEW."creado_en")
  OR (OLD."abierta" AND NOT NEW."abierta")
  OR (OLD."estado" IN ('RESUELTA', 'RETIRADA') AND (OLD."estado", OLD."resultado", OLD."abierta") IS DISTINCT FROM (NEW."estado", NEW."resultado", NEW."abierta"))
) EXECUTE FUNCTION "historia_inmutable"();
CREATE TRIGGER "acuerdo_no_borrar" BEFORE DELETE ON "acuerdo" FOR EACH ROW EXECUTE FUNCTION "historia_inmutable"();
CREATE TRIGGER "acuerdo_no_truncar" BEFORE TRUNCATE ON "acuerdo" FOR EACH STATEMENT EXECUTE FUNCTION "historia_inmutable"();
CREATE TRIGGER "acuerdo_fijo" BEFORE UPDATE ON "acuerdo" FOR EACH ROW WHEN (
  OLD."estado" <> 'ABIERTO' OR (OLD."alegacion_id", OLD."lanzado_por_id", OLD."propuesta", OLD."plazo", OLD."creado_en") IS DISTINCT FROM (NEW."alegacion_id", NEW."lanzado_por_id", NEW."propuesta", NEW."plazo", NEW."creado_en")
) EXECUTE FUNCTION "historia_inmutable"();
CREATE TRIGGER "acuerdo_parte_no_borrar" BEFORE DELETE ON "acuerdo_parte" FOR EACH ROW EXECUTE FUNCTION "historia_inmutable"();
CREATE TRIGGER "acuerdo_parte_no_truncar" BEFORE TRUNCATE ON "acuerdo_parte" FOR EACH STATEMENT EXECUTE FUNCTION "historia_inmutable"();
CREATE TRIGGER "acuerdo_parte_fija" BEFORE UPDATE ON "acuerdo_parte" FOR EACH ROW WHEN (
  OLD."respuesta" IS NOT NULL OR (OLD."acuerdo_id", OLD."participante_id") IS DISTINCT FROM (NEW."acuerdo_id", NEW."participante_id")
) EXECUTE FUNCTION "historia_inmutable"();
CREATE TRIGGER "documento_de_alegacion_fijo" BEFORE UPDATE OR DELETE ON "adjunto" FOR EACH ROW WHEN (OLD."alegacion_id" IS NOT NULL) EXECUTE FUNCTION "historia_inmutable"();
COMMIT;
