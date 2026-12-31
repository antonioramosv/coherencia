-- Los datos de las personas pasan a guardarse cifrados: importes, coordenadas, preferencias y contenidos son ahora texto.
-- El cifrado lo hace la API, así que la base de datos no puede convertir lo que ya hubiera.
BEGIN;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "usuario") THEN
    RAISE EXCEPTION 'Esta base de datos tiene datos sin cifrar. En local: pnpm --filter @coherencia/api exec prisma migrate reset (lo borra todo) y después pnpm seed';
  END IF;
END $$;

-- Lo que la base de datos ya no puede leer lo comprueban los esquemas de packages/comun
ALTER TABLE "bien" DROP CONSTRAINT "bien_importes", DROP CONSTRAINT "gravamen_positivo";
ALTER TABLE "deuda" DROP CONSTRAINT "deuda_positiva";
ALTER TABLE "envio_preferencias" DROP CONSTRAINT "aportacion_positiva";
ALTER TABLE "preferencia" DROP CONSTRAINT "puntos_validos", DROP CONSTRAINT "compartir_lo_que_se_quiere";
DROP TRIGGER "alegacion_fija" ON "alegacion";

-- AlterTable
ALTER TABLE "alegacion" ALTER COLUMN "valor_cent" SET DATA TYPE TEXT,
ALTER COLUMN "valor_antes_cent" SET DATA TYPE TEXT;

-- AlterTable
ALTER TABLE "alegacion_paso" ALTER COLUMN "valor_cent" SET DATA TYPE TEXT;

-- AlterTable
ALTER TABLE "bien" ALTER COLUMN "valor_cent" SET DATA TYPE TEXT,
ALTER COLUMN "carga_cent" DROP DEFAULT,
ALTER COLUMN "carga_cent" SET DATA TYPE TEXT,
ALTER COLUMN "lat" SET DATA TYPE TEXT,
ALTER COLUMN "lon" SET DATA TYPE TEXT,
ALTER COLUMN "gravamen_cent" DROP DEFAULT,
ALTER COLUMN "gravamen_cent" SET DATA TYPE TEXT;

-- AlterTable
ALTER TABLE "condicion" ALTER COLUMN "importe_cent" SET DATA TYPE TEXT;

-- AlterTable
ALTER TABLE "dato_externo" ALTER COLUMN "contenido" SET DATA TYPE TEXT;

-- AlterTable
ALTER TABLE "deuda" ALTER COLUMN "importe_cent" SET DATA TYPE TEXT;

-- AlterTable
ALTER TABLE "envio_preferencias" ALTER COLUMN "aportacion_max_cent" DROP DEFAULT,
ALTER COLUMN "aportacion_max_cent" SET DATA TYPE TEXT;

-- AlterTable
ALTER TABLE "inventario_version" ALTER COLUMN "contenido" SET DATA TYPE TEXT;

-- AlterTable
ALTER TABLE "participante" ADD COLUMN     "acceso_desde" TIMESTAMPTZ;

-- AlterTable
ALTER TABLE "preferencia" DROP COLUMN "nivel",
ADD COLUMN     "nivel" TEXT NOT NULL,
ALTER COLUMN "puntos" SET DATA TYPE TEXT,
ALTER COLUMN "aceptaria_compartir" DROP DEFAULT,
ALTER COLUMN "aceptaria_compartir" SET DATA TYPE TEXT;

-- AlterTable
ALTER TABLE "propuesta" ALTER COLUMN "entrada" SET DATA TYPE TEXT,
ALTER COLUMN "resultado" SET DATA TYPE TEXT,
ALTER COLUMN "motivos_destino" DROP DEFAULT,
ALTER COLUMN "motivos_destino" SET DATA TYPE TEXT;

-- AlterTable
ALTER TABLE "respuesta_compartir" ALTER COLUMN "acepta" SET DATA TYPE TEXT;

-- DropEnum
DROP TYPE "nivel";

-- CreateTable
CREATE TABLE "clave_datos" (
    "id" INTEGER NOT NULL,
    "envuelta" TEXT NOT NULL,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clave_datos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "limite" (
    "clave" TEXT NOT NULL,
    "n" INTEGER NOT NULL,
    "hasta" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "limite_pkey" PRIMARY KEY ("clave")
);

-- CreateIndex
CREATE INDEX "limite_hasta_idx" ON "limite"("hasta");

-- El mismo disparador de antes: no deja cambiar el tipo de una columna que vigila
CREATE TRIGGER "alegacion_fija" BEFORE UPDATE ON "alegacion" FOR EACH ROW WHEN (
  (OLD."proceso_id", OLD."autor_id", OLD."asunto", OLD."sobre", OLD."herencias", OLD."fase", OLD."texto", OLD."valor_cent", OLD."valor_antes_cent", OLD."creado_en")
    IS DISTINCT FROM (NEW."proceso_id", NEW."autor_id", NEW."asunto", NEW."sobre", NEW."herencias", NEW."fase", NEW."texto", NEW."valor_cent", NEW."valor_antes_cent", NEW."creado_en")
  OR (OLD."abierta" AND NOT NEW."abierta")
  OR (OLD."estado" IN ('RESUELTA', 'RETIRADA') AND (OLD."estado", OLD."resultado", OLD."abierta") IS DISTINCT FROM (NEW."estado", NEW."resultado", NEW."abierta"))
) EXECUTE FUNCTION "historia_inmutable"();

-- Sin esta fila, todo lo demás es ilegible
CREATE FUNCTION "clave_datos_fija"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'La clave de los datos no se puede borrar';
END $$;
CREATE TRIGGER "clave_datos_no_borrar" BEFORE DELETE ON "clave_datos" FOR EACH ROW EXECUTE FUNCTION "clave_datos_fija"();
CREATE TRIGGER "clave_datos_no_truncar" BEFORE TRUNCATE ON "clave_datos" FOR EACH STATEMENT EXECUTE FUNCTION "clave_datos_fija"();
COMMIT;
