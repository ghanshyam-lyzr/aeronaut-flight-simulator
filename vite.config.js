import { defineConfig } from 'vite';
// Workers (the forest planter) are ES modules, so they can import the world's code and load the terrain engine.
export default defineConfig({server:{host:'0.0.0.0',port:5173,allowedHosts:['.alpha.site','.run.app']},preview:{host:'0.0.0.0',allowedHosts:['.alpha.site','.run.app']},worker:{format:'es'}});
