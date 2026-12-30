-- El territorio pasa de texto libre a una lista
CREATE TYPE "territorio" AS ENUM ('COMUN', 'GALICIA', 'OTRO', 'NO_LO_SE', 'EXTRANJERO');
ALTER TABLE "herencia" ALTER COLUMN "territorio" TYPE "territorio" USING (
  CASE WHEN "territorio" IS NULL THEN 'NO_LO_SE' WHEN lower(trim("territorio")) = 'galicia' THEN 'GALICIA' ELSE 'NO_LO_SE' END
)::"territorio";
ALTER TABLE "herencia" ALTER COLUMN "territorio" SET DEFAULT 'NO_LO_SE', ALTER COLUMN "territorio" SET NOT NULL;

-- La licencia del Catastro no permite difundir su foto ni su plano originales
DELETE FROM "adjunto" WHERE "origen" = 'CATASTRO';
ALTER TABLE "adjunto" DROP COLUMN "origen";
