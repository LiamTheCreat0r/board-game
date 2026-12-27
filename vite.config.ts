import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Un seul fichier HTML en sortie : il s'ouvre sans serveur.
export default defineConfig({ plugins: [react(), viteSingleFile()] });
