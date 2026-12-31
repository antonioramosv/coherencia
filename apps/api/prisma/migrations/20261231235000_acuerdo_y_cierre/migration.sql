-- CreateEnum
CREATE TYPE "regla_cierre" AS ENUM ('ACUERDO_DE_TODOS', 'TESTADOR', 'CONTADOR_PARTIDOR', 'CONTADOR_PARTIDOR_DATIVO', 'MAYORIA_GALICIA', 'TERCERO', 'MAYORIA_PACTADA');

-- CreateEnum
CREATE TYPE "decision_propuesta" AS ENUM ('ACEPTA', 'ALEGA');

-- CreateEnum
CREATE TYPE "estado_intercambio" AS ENUM ('PENDIENTE', 'ACEPTADO', 'DESCARTADO', 'RETIRADO', 'INCORPORADO');

-- AlterTable
ALTER TABLE "herencia" ADD COLUMN     "regla" "regla_cierre" NOT NULL DEFAULT 'ACUERDO_DE_TODOS',
ADD COLUMN     "regla_decide" TEXT;

-- AlterTable
ALTER TABLE "proceso" ADD COLUMN     "nota_fase" TEXT;

-- CreateTable
CREATE TABLE "conformidad_necesaria" (
    "herencia_id" UUID NOT NULL,
    "participante_id" UUID NOT NULL,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conformidad_necesaria_pkey" PRIMARY KEY ("herencia_id","participante_id")
);

-- CreateTable
CREATE TABLE "aceptacion" (
    "id" UUID NOT NULL,
    "proceso_id" UUID NOT NULL,
    "propuesta_id" UUID NOT NULL,
    "participante_id" UUID NOT NULL,
    "respondido_por_id" UUID NOT NULL,
    "decision" "decision_propuesta" NOT NULL,
    "conformes" TEXT[],
    "alegacion_id" UUID,
    "orden" SERIAL NOT NULL,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "aceptacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "intercambio" (
    "id" UUID NOT NULL,
    "propuesta_id" UUID NOT NULL,
    "de_id" UUID NOT NULL,
    "con_id" UUID NOT NULL,
    "da" UUID[],
    "recibe" UUID[],
    "estado" "estado_intercambio" NOT NULL DEFAULT 'PENDIENTE',
    "respondido_en" TIMESTAMPTZ,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "intercambio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "encuentro" (
    "id" UUID NOT NULL,
    "proceso_id" UUID NOT NULL,
    "fecha" TIMESTAMPTZ NOT NULL,
    "lugar" TEXT NOT NULL,
    "resumen" TEXT,
    "asistentes" UUID[],
    "terminado_en" TIMESTAMPTZ,
    "propuesta_id" UUID,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "encuentro_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "conformidad_necesaria_participante_id_idx" ON "conformidad_necesaria"("participante_id");

-- CreateIndex
CREATE INDEX "aceptacion_propuesta_id_participante_id_orden_idx" ON "aceptacion"("propuesta_id", "participante_id", "orden");

-- CreateIndex
CREATE INDEX "intercambio_propuesta_id_idx" ON "intercambio"("propuesta_id");

-- CreateIndex
CREATE INDEX "encuentro_proceso_id_idx" ON "encuentro"("proceso_id");

-- AddForeignKey
ALTER TABLE "conformidad_necesaria" ADD CONSTRAINT "conformidad_necesaria_herencia_id_fkey" FOREIGN KEY ("herencia_id") REFERENCES "herencia"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conformidad_necesaria" ADD CONSTRAINT "conformidad_necesaria_participante_id_fkey" FOREIGN KEY ("participante_id") REFERENCES "participante"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aceptacion" ADD CONSTRAINT "aceptacion_proceso_id_fkey" FOREIGN KEY ("proceso_id") REFERENCES "proceso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aceptacion" ADD CONSTRAINT "aceptacion_propuesta_id_fkey" FOREIGN KEY ("propuesta_id") REFERENCES "propuesta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aceptacion" ADD CONSTRAINT "aceptacion_participante_id_fkey" FOREIGN KEY ("participante_id") REFERENCES "participante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aceptacion" ADD CONSTRAINT "aceptacion_respondido_por_id_fkey" FOREIGN KEY ("respondido_por_id") REFERENCES "participante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aceptacion" ADD CONSTRAINT "aceptacion_alegacion_id_fkey" FOREIGN KEY ("alegacion_id") REFERENCES "alegacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intercambio" ADD CONSTRAINT "intercambio_propuesta_id_fkey" FOREIGN KEY ("propuesta_id") REFERENCES "propuesta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intercambio" ADD CONSTRAINT "intercambio_de_id_fkey" FOREIGN KEY ("de_id") REFERENCES "participante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intercambio" ADD CONSTRAINT "intercambio_con_id_fkey" FOREIGN KEY ("con_id") REFERENCES "participante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "encuentro" ADD CONSTRAINT "encuentro_proceso_id_fkey" FOREIGN KEY ("proceso_id") REFERENCES "proceso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "encuentro" ADD CONSTRAINT "encuentro_propuesta_id_fkey" FOREIGN KEY ("propuesta_id") REFERENCES "propuesta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Garantías
-- Decir quién decide solo tiene sentido, y es obligatorio, con las reglas en las que decide alguien
ALTER TABLE "herencia" ADD CONSTRAINT "regla_con_quien_decide" CHECK (
  ("regla" IN ('CONTADOR_PARTIDOR', 'CONTADOR_PARTIDOR_DATIVO', 'TERCERO', 'MAYORIA_PACTADA')) = ("regla_decide" IS NOT NULL)
);
ALTER TABLE "aceptacion" ADD CONSTRAINT "alega_con_alegacion" CHECK (("decision" = 'ALEGA') = ("alegacion_id" IS NOT NULL));
ALTER TABLE "intercambio" ADD CONSTRAINT "entre_dos" CHECK ("de_id" <> "con_id" AND cardinality("da") + cardinality("recibe") > 0);
ALTER TABLE "encuentro" ADD CONSTRAINT "terminado_con_resumen" CHECK (("terminado_en" IS NULL) = ("resumen" IS NULL));
CREATE UNIQUE INDEX "un_encuentro_convocado" ON "encuentro" ("proceso_id") WHERE "terminado_en" IS NULL;
-- Lo que alguien respondió y lo que se escribió de una puesta en común no cambian
CREATE TRIGGER "aceptacion_inmutable" BEFORE UPDATE OR DELETE ON "aceptacion" FOR EACH ROW EXECUTE FUNCTION "historia_inmutable"();
CREATE TRIGGER "aceptacion_no_truncar" BEFORE TRUNCATE ON "aceptacion" FOR EACH STATEMENT EXECUTE FUNCTION "historia_inmutable"();
CREATE TRIGGER "encuentro_terminado_fijo" BEFORE UPDATE OR DELETE ON "encuentro" FOR EACH ROW WHEN (OLD."terminado_en" IS NOT NULL) EXECUTE FUNCTION "historia_inmutable"();
CREATE TRIGGER "encuentro_no_truncar" BEFORE TRUNCATE ON "encuentro" FOR EACH STATEMENT EXECUTE FUNCTION "historia_inmutable"();
