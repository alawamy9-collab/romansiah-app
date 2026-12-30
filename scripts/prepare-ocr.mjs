import {mkdir,copyFile} from 'node:fs/promises';
const out=new URL('../public/ocr/',import.meta.url);
await mkdir(out,{recursive:true});
const files={
 'worker.min.js':'tesseract.js/dist/worker.min.js',
 'worker.min.js.LICENSE.txt':'tesseract.js/dist/worker.min.js.LICENSE.txt',
 'tesseract-core-lstm.wasm.js':'tesseract.js-core/tesseract-core-lstm.wasm.js',
 'core-LICENSE.txt':'tesseract.js-core/LICENSE',
 'ara.traineddata.gz':'@tesseract.js-data/ara/4.0.0_best_int/ara.traineddata.gz',
 'eng.traineddata.gz':'@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'
};
for(const [name,path] of Object.entries(files))await copyFile(new URL('../node_modules/'+path,import.meta.url),new URL(name,out));
