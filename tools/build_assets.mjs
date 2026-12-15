import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd(),out=path.join(root,'site_dist');
fs.rmSync(out,{recursive:true,force:true});
fs.mkdirSync(path.join(out,'admin','assets'),{recursive:true});
fs.mkdirSync(path.join(out,'assets'),{recursive:true});
fs.mkdirSync(path.join(out,'password-setup'),{recursive:true});
for(const [src,dst] of [['index.html','index.html'],['public/robots.txt','robots.txt'],['public/sitemap.xml','sitemap.xml'],['password-setup/index.html','password-setup/index.html'],['admin/index.html','admin/index.html'],['admin/assets/admin.css','admin/assets/admin.css'],['admin/assets/admin.js','admin/assets/admin.js'],['public/assets/site.css','assets/site.css'],['public/assets/site.js','assets/site.js'],['public/assets/checkout.js','assets/checkout.js'],['public/assets/pickup-stores.json','assets/pickup-stores.json'],['public/assets/yati-share.jpg','assets/yati-share.jpg']])fs.copyFileSync(path.join(root,src),path.join(out,dst));
const sha=(process.env.GITHUB_SHA||'').trim();
if(sha){if(!/^[0-9a-f]{40}$/.test(sha))throw Error('Invalid GITHUB_SHA');fs.writeFileSync(path.join(out,'deployment-version.json'),JSON.stringify({commit:sha})+'\n');}
console.log('Static assets built:',out);
