// Se ejecuta antes de cada archivo de prueba: apunta la app a la base de pruebas.
import 'dotenv/config';

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.NODE_ENV = 'test';
process.env.THROTTLE_DISABLED = 'true';
process.env.SWAGGER_ENABLED = 'false';
process.env.STORAGE_DIR = './storage-test';
