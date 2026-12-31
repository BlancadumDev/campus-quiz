// Importar SIEMPRE antes que el código del servidor: evita que las pruebas toquen la base de datos real.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'campusquiz-test-'));
process.env.DATA_FILE = path.join(tmpDir, 'db.json');
process.on('exit', () => fs.rmSync(tmpDir, { recursive: true, force: true }));
