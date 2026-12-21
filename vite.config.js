import { defineConfig } from 'vite';
// base relativa: funciona em GitHub Pages (/Book_Descarte/) e local
export default defineConfig({ base: './', build: { target: 'es2022' } });
