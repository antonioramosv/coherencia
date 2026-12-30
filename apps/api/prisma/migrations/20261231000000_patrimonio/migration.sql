-- CreateEnum
CREATE TYPE "categoria" AS ENUM ('INMUEBLE', 'VEHICULO', 'DINERO', 'INVERSION', 'JOYA', 'MUEBLE', 'ARTE', 'RECUERDO', 'OTRO');

-- CreateEnum
CREATE TYPE "destino" AS ENUM ('REPARTIR', 'VENDER', 'DONAR', 'COPROPIEDAD');

-- CreateEnum
CREATE TYPE "origen_valor" AS ENUM ('TASACION', 'VALOR_REFERENCIA', 'ESTIMACION_ACORDADA', 'ESTIMACION_COORDINADOR');

-- CreateEnum
CREATE TYPE "tipo_adjunto" AS ENUM ('FOTO', 'DOCUMENTO');

-- CreateEnum
CREATE TYPE "tipo_comentario" AS ENUM ('COMENTARIO', 'RECUERDO', 'BIEN_QUE_FALTA', 'VALOR_CUESTIONADO', 'CONDICION_CUESTIONADA');

-- AlterTable
ALTER TABLE "participante" ADD COLUMN     "inventario_visto_en" TIMESTAMPTZ;

-- CreateTable
CREATE TABLE "bien" (
    "id" UUID NOT NULL,
    "proceso_id" UUID NOT NULL,
    "categoria" "categoria" NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "valor_cent" BIGINT,
    "carga_cent" BIGINT NOT NULL DEFAULT 0,
    "origen_valor" "origen_valor",
    "fecha_valor" DATE,
    "destino" "destino" NOT NULL DEFAULT 'REPARTIR',
    "ref_catastral" TEXT,
    "direccion" TEXT,
    "lat" DOUBLE PRECISION,
    "lon" DOUBLE PRECISION,
    "version" INTEGER NOT NULL DEFAULT 0,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "bien_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bien_herencia" (
    "id" UUID NOT NULL,
    "bien_id" UUID NOT NULL,
    "herencia_id" UUID NOT NULL,
    "parte_num" INTEGER NOT NULL,
    "parte_den" INTEGER NOT NULL,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "bien_herencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dato_externo" (
    "id" UUID NOT NULL,
    "bien_id" UUID NOT NULL,
    "fuente" TEXT NOT NULL,
    "contenido" JSONB NOT NULL,
    "consultado_en" TIMESTAMPTZ NOT NULL,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "dato_externo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "adjunto" (
    "id" UUID NOT NULL,
    "bien_id" UUID NOT NULL,
    "tipo" "tipo_adjunto" NOT NULL,
    "nombre" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "clave_almacenamiento" TEXT NOT NULL,
    "visible_para_todos" BOOLEAN NOT NULL DEFAULT true,
    "origen" TEXT NOT NULL DEFAULT 'PERSONA',
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "adjunto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deuda" (
    "id" UUID NOT NULL,
    "herencia_id" UUID NOT NULL,
    "concepto" TEXT NOT NULL,
    "importe_cent" BIGINT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "deuda_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comentario" (
    "id" UUID NOT NULL,
    "proceso_id" UUID NOT NULL,
    "bien_id" UUID,
    "autor_id" UUID NOT NULL,
    "tipo" "tipo_comentario" NOT NULL,
    "texto" TEXT NOT NULL,
    "resuelto_en" TIMESTAMPTZ,
    "resuelto_por_id" UUID,
    "respuesta" TEXT,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "comentario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventario_version" (
    "id" UUID NOT NULL,
    "proceso_id" UUID NOT NULL,
    "numero" INTEGER NOT NULL,
    "contenido" JSONB NOT NULL,
    "motivo_sin_confirmar" TEXT,
    "publicado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "inventario_version_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "bien_proceso_id_idx" ON "bien"("proceso_id");

-- CreateIndex
CREATE INDEX "bien_herencia_herencia_id_idx" ON "bien_herencia"("herencia_id");

-- CreateIndex
CREATE UNIQUE INDEX "bien_herencia_bien_id_herencia_id_key" ON "bien_herencia"("bien_id", "herencia_id");

-- CreateIndex
CREATE UNIQUE INDEX "dato_externo_bien_id_fuente_key" ON "dato_externo"("bien_id", "fuente");

-- CreateIndex
CREATE UNIQUE INDEX "adjunto_clave_almacenamiento_key" ON "adjunto"("clave_almacenamiento");

-- CreateIndex
CREATE INDEX "adjunto_bien_id_idx" ON "adjunto"("bien_id");

-- CreateIndex
CREATE INDEX "deuda_herencia_id_idx" ON "deuda"("herencia_id");

-- CreateIndex
CREATE INDEX "comentario_proceso_id_idx" ON "comentario"("proceso_id");

-- CreateIndex
CREATE UNIQUE INDEX "inventario_version_proceso_id_numero_key" ON "inventario_version"("proceso_id", "numero");

-- AddForeignKey
ALTER TABLE "bien" ADD CONSTRAINT "bien_proceso_id_fkey" FOREIGN KEY ("proceso_id") REFERENCES "proceso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bien_herencia" ADD CONSTRAINT "bien_herencia_bien_id_fkey" FOREIGN KEY ("bien_id") REFERENCES "bien"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bien_herencia" ADD CONSTRAINT "bien_herencia_herencia_id_fkey" FOREIGN KEY ("herencia_id") REFERENCES "herencia"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dato_externo" ADD CONSTRAINT "dato_externo_bien_id_fkey" FOREIGN KEY ("bien_id") REFERENCES "bien"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adjunto" ADD CONSTRAINT "adjunto_bien_id_fkey" FOREIGN KEY ("bien_id") REFERENCES "bien"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deuda" ADD CONSTRAINT "deuda_herencia_id_fkey" FOREIGN KEY ("herencia_id") REFERENCES "herencia"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comentario" ADD CONSTRAINT "comentario_proceso_id_fkey" FOREIGN KEY ("proceso_id") REFERENCES "proceso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comentario" ADD CONSTRAINT "comentario_bien_id_fkey" FOREIGN KEY ("bien_id") REFERENCES "bien"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comentario" ADD CONSTRAINT "comentario_autor_id_fkey" FOREIGN KEY ("autor_id") REFERENCES "participante"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventario_version" ADD CONSTRAINT "inventario_version_proceso_id_fkey" FOREIGN KEY ("proceso_id") REFERENCES "proceso"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Reglas que no dependen de la aplicación
ALTER TABLE "bien" ADD CONSTRAINT "bien_importes" CHECK ("carga_cent" >= 0 AND ("valor_cent" IS NULL OR "valor_cent" >= "carga_cent"));
ALTER TABLE "bien" ADD CONSTRAINT "bien_valor_con_origen" CHECK ("valor_cent" IS NULL OR ("origen_valor" IS NOT NULL AND "fecha_valor" IS NOT NULL));
ALTER TABLE "bien_herencia" ADD CONSTRAINT "parte_valida" CHECK ("parte_num" > 0 AND "parte_num" <= "parte_den");
ALTER TABLE "deuda" ADD CONSTRAINT "deuda_positiva" CHECK ("importe_cent" > 0);
ALTER TABLE "comentario" ADD CONSTRAINT "comentario_con_bien" CHECK (("tipo" = 'BIEN_QUE_FALTA') = ("bien_id" IS NULL));
