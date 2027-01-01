import esbuild from 'esbuild';
await esbuild.build({entryPoints:['src/main.ts'],bundle:true,external:['obsidian'],format:'cjs',target:'es2021',outfile:'main.js',loader:{'.png':'binary','.jpg':'binary'},minify:true,logLevel:'warning'});
await esbuild.build({entryPoints:['src/layout.ts','src/pdf.ts','src/image.ts'],bundle:true,format:'esm',platform:'node',target:'es2021',outdir:'build',logLevel:'warning'});
