-- AlterTable
ALTER TABLE "business_settings" ADD COLUMN     "installation_options" TEXT[] DEFAULT ARRAY['Instalación en muro', 'Instalación en azotea', 'Instalación en techo o losa', 'Requiere escalera o andamio', 'Requiere preparación eléctrica', 'Requiere tubería adicional', 'Retiro de equipo anterior']::TEXT[],
ADD COLUMN     "note_options" TEXT[] DEFAULT ARRAY[]::TEXT[];
