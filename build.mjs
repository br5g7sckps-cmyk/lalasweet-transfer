import {mkdir,readFile,writeFile} from 'node:fs/promises';
let html=await readFile('public/index.html','utf8');
if(process.env.APPROVED_BROWSER_FILE_READ==='true')html=html.replace('const HOSTED_FILE_READ = false;', 'const HOSTED_FILE_READ = true;');
await mkdir('dist',{recursive:true});await writeFile('dist/index.html',html);
