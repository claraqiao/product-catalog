import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker from '../worker/index.js';

const sqlite=new DatabaseSync(':memory:');
const migrations=new URL('../migrations/',import.meta.url);
for(const file of readdirSync(migrations).sort())sqlite.exec(readFileSync(new URL(file,migrations),'utf8'));
const DB={
 prepare(sql){
  const statement=sqlite.prepare(sql);
  const bind=(...values)=>({
   all:()=>({results:statement.all(...values)}),
   first:()=>statement.get(...values),
   run:()=>{
    const {changes,lastInsertRowid}=statement.run(...values);
    return {meta:{changes,last_row_id:lastInsertRowid}};
   }
  });
  return {...bind(),bind};
 },
 batch(statements){
  sqlite.exec('BEGIN');
  try{
   const results=statements.map(statement=>statement.run());
   sqlite.exec('COMMIT');
   return results;
  }catch(error){
   sqlite.exec('ROLLBACK');
   throw error;
  }
 }
};
const origin='https://catalog.test',secret='isolated-test-only';
const payload=Buffer.from(JSON.stringify({u:'test',e:Math.floor(Date.now()/1000)+60})).toString('base64url');
const signature=createHmac('sha256',secret).update(payload).digest('base64url');
async function call(path,{method='GET',body,auth=true}={}){
 const headers={Origin:origin};
 if(auth)headers.Cookie=`catalog_admin_session=${payload}.${signature}`;
 if(body&&!(body instanceof FormData)){
  headers['Content-Type']='application/json';
  body=JSON.stringify(body);
 }
 return worker.fetch(new Request(origin+path,{method,headers,body}),{DB,SESSION_SECRET:secret});
}
async function expect(path,status,options){
 const response=await call(path,options);
 const text=await response.text();
 assert.equal(response.status,status,text);
 return JSON.parse(text);
}
const products='/api/admin/products';
const storefront='/catalog/products.json';
const post=body=>({method:'POST',body});
const first={sku:'A',name:'A',keywords:'舊關鍵字',price:'0590'};
const {id}=await expect(products,201,post(first));
await expect(products,201,post({sku:'B',name:'B',status:'active'}));
await expect(products,400,post({sku:'C',name:'C',price:'4.5'}));
const publish=`${products}/${id}/publish`;
await expect(publish,401,{...post({}),auth:false});
await expect(publish,422,post({}));
const fd=new FormData();
fd.append('productId',String(id));
fd.append('uploadToken',randomUUID());
for(const key of ['original','display','thumb']){
 fd.append(key,new Blob([new Uint8Array([255,216,255,217])],{type:'image/jpeg'}),'photo.jpg');
}
await expect('/api/admin/photos/upload',200,post(fd));
assert.deepEqual(await expect(storefront,200),[]);
await expect(publish,200,post({}));
let [item,...other]=await expect(storefront,200);
assert.equal(other.length,0);
assert.equal(item.sku,'A');
assert.equal(item.price,'590');
assert.equal(item.keywords,'舊關鍵字');
assert.equal((await call(item.images[0].src,{auth:false})).status,200);
await expect(`${products}/${id}`,200,{method:'PUT',body:{name:'A',price:''}});
assert.equal((await expect(storefront,200))[0].price,'590');
await expect(publish,200,post({}));
[item]=await expect(storefront,200);
assert.equal(item.price,undefined);
assert.equal(item.keywords,'舊關鍵字');
const admin=await expect('/api/admin/bootstrap',200);
assert.equal(admin.products.find(product=>product.id===id).price,'');
await expect(`${products}/${id}/archive`,200,post({}));
assert.deepEqual(await expect(storefront,200),[]);
assert.equal((await call(item.images[0].src,{auth:false})).status,404);
await expect(publish,200,post({}));
assert.equal((await call(item.images[0].src,{auth:false})).status,200);
console.log('PASS isolated direct upload, price, scoped publication, archive and relist');
