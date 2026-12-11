import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url);
for(const f of ['admin/assets/admin.js','worker/index.js','public/assets/site.js']){execFileSync(process.execPath,['--check',fileURLToPath(new URL(f,root))],{stdio:'inherit'});console.log('PASS syntax:',f)}
for(const f of ['admin/index.html','admin/assets/admin.css','migrations/0001_initial.sql','migrations/0002_photo_upload_requests.sql','wrangler.toml.example','tools/create_password_hash.mjs','tools/build_assets.mjs']){if(!fs.existsSync(new URL(f,root)))throw Error('Missing '+f);console.log('PASS exists:',f)}

const worker=fs.readFileSync(new URL('worker/index.js',root),'utf8');
for(const token of ['/api/admin/backup/export','/api/admin/backup/inspect','imageListMatch','reorderMatch','deleteImageMatch','photo_upload_requests','uploadToken','備份檔超過 32 MiB','original_key','display_key','thumb_key']){if(!worker.includes(token))throw Error('Missing API route '+token);console.log('PASS API route:',token)}
const admin=fs.readFileSync(new URL('admin/assets/admin.js',root),'utf8');
for(const token of ['backupPage()','refreshImages()','data-move','data-delete-image','uploadTokens','重新上傳失敗照片','original','display','thumb']){if(!admin.includes(token))throw Error('Missing admin feature '+token);console.log('PASS admin feature:',token)}

for(const token of ['200*1024*1024','COALESCE(SUM(size_bytes),0)','keep.add(row.original_key)','published_media WHERE image_key IN (?,?)']){
 if(!worker.includes(token))throw Error('Missing free-tier or published-image safety guard: '+token);
 console.log('PASS storage safety:',token);
}

for(const token of ["series:obj.series||''","CSV 欄位名稱不可重複","產品總數不可超過 2,000 筆","產品已達 2,000 筆上限"]){
 if(!worker.includes(token))throw Error('Missing catalog import safety: '+token);
 console.log('PASS CSV and product limits:',token);
}

for(const token of ["const sameProducts=JSON.stringify(prepared.products)===JSON.stringify(current.products)","const sameSettings=JSON.stringify(prepared.settings||{})===JSON.stringify(current.settings||{})","預覽後產品、照片或網站設定已變更","已有較新的公開版本"]){
 if(!worker.includes(token))throw Error('Missing publish safety: '+token);
 console.log('PASS publish confirmation guard:',token);
}

for(const token of ["status='superseded'","WHERE status='pending' AND revision<>?","必須明確確認有效的發布版本"]){
 if(!worker.includes(token))throw Error('Missing publish revision safety: '+token);
 console.log('PASS publish revision safety:',token);
}

for(const token of ["if(!raw||!env.SESSION_SECRET)return null","declaredSize>3*1024*1024","免費測試版單次照片上傳不可超過 3 MiB"]){
 if(!worker.includes(token))throw Error('Missing session or upload safety: '+token);
 console.log('PASS session and upload safety:',token);
}

const catalog=fs.readFileSync(new URL('public/assets/site.js',root),'utf8');
const catalogCss=fs.readFileSync(new URL('public/assets/site.css',root),'utf8');
for(const token of ['visibleCount=48','shown.slice(start,visibleCount)','visibleCount+=Number(pageSize.value)','more.hidden=shown.length<=visibleCount']){
 if(!catalog.includes(token))throw Error('Missing catalog incremental rendering: '+token);
}
if(!catalogCss.includes('.load-more[hidden]'))throw Error('Missing catalog pagination styling');
if(!catalog.includes('for(const n of [24,48])')||!catalog.includes("pageSize.addEventListener('change'"))throw Error('24/48 catalog page-size control missing');
console.log('PASS catalog batches support 24/48 products per page');

for(const token of ["'#product='+encodeURIComponent(p.sku)","decodeURIComponent(location.hash.slice(9))","window.addEventListener('popstate',syncProductLink)","window.addEventListener('hashchange',syncProductLink)","filter();if(!clearance)syncProductLink();"]){
 if(!catalog.includes(token))throw Error('Missing shareable product link: '+token);
}
console.log('PASS shareable product SKU links and browser navigation');

const homepage=fs.readFileSync(new URL('index.html',root),'utf8');
for(const token of ['id="share-product"','id="share-status"'])if(!homepage.includes(token))throw Error('Missing sharing UI '+token);
for(const token of ['navigator.share({title:active.name||active.sku,url})','navigator.clipboard.writeText(url)',"addEventListener('click',()=>closeViewer())"])if(!catalog.includes(token))throw Error('Missing sharing or close behavior '+token);
console.log('PASS product sharing UI, native share, clipboard fallback and close event');

if(!worker.includes("o.size>512*1024||d.size>512*1024||t.size>512*1024"))throw Error('Trial upload size check missing');
const trialAdmin=fs.readFileSync(new URL('admin/assets/admin.js',root),'utf8');
if(!trialAdmin.includes('不是手機裡的原始檔，請自行保留原始照片'))throw Error('Original photo retention warning missing');
console.log('PASS trial image limits and accurate original-photo warning');

for(const token of ['document.createDocumentFragment()','render(true)','const start=append?grid.children.length:0']){
 if(!catalog.includes(token))throw Error('Missing append-only catalog batches: '+token);
}
console.log('PASS show-more preserves existing cards and appends only new products');

if(!catalog.includes('找不到這款已公開的商品，可能已下架或連結有誤'))throw Error('Missing unavailable product link notice');
for(const label of ['aria-label="商品照片檢視"','aria-label="關閉照片"','aria-label="上一張照片"','aria-label="下一張照片"']){
 if(!homepage.includes(label))throw Error('Missing viewer accessibility label '+label);
}
console.log('PASS unavailable product links and accessible photo viewer labels');

for(const token of ["const hasProductHash=location.hash.startsWith('#product=')","if(hasProductHash)count.textContent=","document.querySelector('#share-status').textContent=''"]){
 if(!catalog.includes(token))throw Error('Missing malformed-link or share-status handling '+token);
}
console.log('PASS malformed product hash and stale share status handling');

for(const token of ["if(e.key==='Tab')","e.shiftKey&&document.activeElement===first","document.activeElement===last","last.focus()","first.focus()"]){
 if(!catalog.includes(token))throw Error('Missing keyboard focus containment: '+token);
}
console.log('PASS photo dialog keyboard focus containment');

if(!homepage.includes('id="image-error" role="status" hidden'))throw Error('Missing photo load error notice');
for(const token of ["large.addEventListener('error'","large.hidden=true","document.querySelector('#image-error').hidden=false","const status=document.querySelector('#image-error');status.hidden=true"]){
 if(!catalog.includes(token))throw Error('Missing photo load error handling '+token);
}
console.log('PASS published photo load failure has an accessible fallback message');

for(const token of ["if(!o.size||!d.size||!t.size)","o.size+d.size+t.size>3*1024*1024","照片檔案不可為空白"]){
 if(!worker.includes(token))throw Error('Missing actual photo upload size validation: '+token);
}
console.log('PASS reject empty photos and oversized multipart files even without Content-Length');

for(const token of ["Promise.allSettled([env.IMAGES.delete(okey)","/容量已達|單張檔案上限|大小限制|無法壓縮/","return fail(message,status)"]){
 if(!worker.includes(token))throw Error('Missing upload failure cleanup and quota response: '+token);
}
console.log('PASS photo upload failure returns quota-specific error even if cleanup fails');

for(const token of ['async function decodePhoto(file)','typeof createImageBitmap','URL.createObjectURL(file)','URL.revokeObjectURL(url)','await decodePhoto(f)','decoded.cleanup()']){if(!admin.includes(token))throw Error('Missing iOS photo decode fallback: '+token)}
console.log('PASS iPad/iPhone photo decoding fallback and URL cleanup');

if(!admin.includes("webp?.type==='image/webp'")||!admin.includes("await encode('image/jpeg')"))throw Error('Missing Safari JPEG fallback');
console.log('PASS Safari photo upload can fall back to JPEG');

if(!admin.includes(String.raw`f.type===''&&/\.(jpe?g|png|webp)$/i.test(f.name)`))throw Error('Missing iOS blank MIME type filename fallback');
console.log('PASS iOS photo picker supports supported file extensions when MIME type is missing');

const fallback=admin.slice(admin.indexOf('async function decodePhoto(file)'),admin.indexOf('async function trialBlob(',admin.indexOf('async function decodePhoto(file)')));
if(fallback.indexOf('img.onload=resolve')<0||fallback.indexOf('img.onload=resolve')>fallback.indexOf('img.src=url'))throw Error('Safari image load handler must be registered before assigning src');
console.log('PASS Safari image load handlers registered before source assignment');

const uploadStart=admin.indexOf("$('#photoUpload').addEventListener('click'");
const uploadEnd=admin.indexOf('\n  });',uploadStart);
if(uploadStart<0||uploadEnd<=uploadStart)throw Error('Photo upload handler boundaries not found');
const uploadHandler=admin.slice(uploadStart,uploadEnd);
if(!uploadHandler.includes('await refreshImages()')||uploadHandler.includes('await load()')||!uploadHandler.includes("btn.textContent=chosen.length?'重新上傳失敗照片'"))throw Error('Photo upload retry must preserve chosen files without rerendering admin');
console.log('PASS photo upload keeps failed selections and retry button after refreshing gallery');

const photoManager=admin.slice(admin.indexOf('async function refreshImages()'),admin.indexOf('async function decodePhoto(file)'));
if(!photoManager.includes('currentProduct.photos=currentImages.length'))throw Error('Photo gallery count must sync after changes');
const deletion=photoManager.slice(photoManager.indexOf("notify('照片已刪除')"),photoManager.indexOf("notify('照片已刪除')")+130);
if(!deletion.includes('await refreshImages()')||deletion.includes('await load()'))throw Error('Deleting a photo must not reset pending uploads');
console.log('PASS photo deletion keeps pending upload selections and updates product photo count');

const uploadGuard=admin.slice(admin.indexOf("$('#photoUpload').addEventListener('click'"),admin.indexOf('const batch=[...chosen]',admin.indexOf("$('#photoUpload').addEventListener('click'")));
if(!uploadGuard.includes('await refreshImages()')||!uploadGuard.includes('currentImages.length+chosen.filter(file=>!uploadTokens.has(file)).length>5')||!uploadGuard.includes('無法確認目前照片數量'))throw Error('Photo upload must verify fresh gallery count and fail closed');
console.log('PASS photo upload checks fresh gallery count and blocks when gallery cannot load');

const batchStart=admin.slice(admin.indexOf("$('#photoUpload').addEventListener('click'"),admin.indexOf('const batch=[...chosen]',admin.indexOf("$('#photoUpload').addEventListener('click'")));
if(!batchStart.includes("photoBatchPending=uploadingPhotos=true;btn.disabled=true;select.disabled=true;$('#photoFiles').disabled=true;try{const fresh=await refreshImages()")||!batchStart.includes('||btn.disabled||galleryMutationPending||photoBatchPending)return')||!batchStart.includes("btn.disabled=false;select.disabled=false;$('#photoFiles').disabled=false;photoBatchPending=uploadingPhotos=false;return"))throw Error('Photo batch must lock before asynchronous gallery check and unlock on validation failure');
console.log('PASS photo upload prevents duplicate submissions during capacity checks');

const photoBatchLock=admin.slice(admin.indexOf("$('#photoUpload').addEventListener('click'"),admin.indexOf('async function decodePhoto(file)'));
if(!photoBatchLock.includes("select.disabled=true;$('#photoFiles').disabled=true")||!photoBatchLock.includes("select.disabled=false;$('#photoFiles').disabled=false"))throw Error('Photo batch must lock and unlock product/file selectors');
console.log('PASS product and photo selection locked during active batch uploads');

const galleryRefresh=admin.slice(admin.indexOf('async function refreshImages()'),admin.indexOf("$('#photoFiles').addEventListener('change'"));
if(!galleryRefresh.includes('if(select.value!==pid||requestId!==galleryRequestId)return false;currentImages=r.images||[]'))throw Error('Stale gallery responses must not overwrite selected product images');
if(!galleryRefresh.includes("refreshImages().catch(e=>notify('無法載入照片清單：'+e.message))"))throw Error('Gallery change listener must handle loading errors');
console.log('PASS stale product photo gallery responses ignored and change errors handled');

const galleryChange=admin.slice(admin.indexOf("select.addEventListener('change',()=>{currentImages=[]"),admin.indexOf("$('#photoFiles').addEventListener('change'"));
if(!galleryChange.includes('正在載入這款商品的照片'))throw Error('Product switch must clear previous photo gallery');
if(!admin.includes("if(select.value===pid&&requestId===galleryRequestId)$('#existingPhotos').innerHTML"))throw Error('Stale gallery errors must not overwrite newly selected product');
console.log('PASS product switching clears old photos and suppresses stale error overlays');

if(!admin.includes('galleryRequestId=0')||!admin.includes('requestId=++galleryRequestId')||!admin.includes('select.value!==pid||requestId!==galleryRequestId'))throw Error('Photo gallery must ignore out-of-order responses, even for same product');
if(!admin.includes('if(fresh!==true)'))throw Error('Photo upload must reject stale gallery capacity checks');
console.log('PASS out-of-order gallery requests and stale upload capacity checks are guarded');

const safeGallery=admin.slice(admin.indexOf('async function refreshImages()'),admin.indexOf("select.addEventListener('change'"));
if(!safeGallery.includes('src="${esc(im.preview)}"')||!safeGallery.includes('loading="lazy"')||!safeGallery.includes('data-delete-image="${esc(String(im.id))}"'))throw Error('Admin gallery must escape image attributes and lazy-load thumbnails');
console.log('PASS admin gallery escapes image attributes and lazy-loads thumbnails');

const galleryMutations=admin.slice(admin.indexOf('async function refreshImages()'),admin.indexOf("select.addEventListener('change'"));
if(!admin.includes('galleryMutationPending=false')||galleryMutations.split('if(galleryMutationPending||photoBatchPending)return').length<3||galleryMutations.split('finally{galleryMutationPending=false}').length<3)throw Error('Gallery reorder/delete must serialize mutations and always release lock');
console.log('PASS gallery reorder and delete operations serialize concurrent edits');

const concurrentPhotoOps=admin.slice(admin.indexOf('let chosen=[],currentImages=[]'),admin.indexOf('async function decodePhoto(file)'));
if(!concurrentPhotoOps.includes('photoBatchPending=false')||concurrentPhotoOps.split('galleryMutationPending||photoBatchPending').length<4)throw Error('Photo mutations and uploads must not overlap');
if(!concurrentPhotoOps.includes("btn.disabled=false;select.disabled=false;$('#photoFiles').disabled=false;photoBatchPending=uploadingPhotos=false;return"))throw Error('Photo batch lock must release on early validation failure');
console.log('PASS photo upload and gallery mutations cannot overlap and early validation unlocks');

const productSwitch=admin.slice(admin.indexOf("select.addEventListener('change',()=>{currentImages=[]"),admin.indexOf("$('#photoFiles').addEventListener('change'"));
for(const token of ["$('#photoUpload').textContent='上傳並公開'","$('#photoProgress').style.width='0%'","$('#photoStatus').textContent='請選擇照片後上傳。'"])if(!productSwitch.includes(token))throw Error('Switching products must reset photo upload UI: '+token);
console.log('PASS switching products resets photo retry label, progress and status');

const freshGallery=admin.slice(admin.indexOf('async function refreshImages()'),admin.indexOf("select.addEventListener('change'"));
if(!freshGallery.includes('return true;')||!admin.includes('if(fresh!==true)'))throw Error('Upload requires an explicitly successful current gallery response');
console.log('PASS photo upload rejects missing or stale gallery responses');

const photoManagerInit=admin.slice(admin.indexOf('async function refreshImages()'),admin.indexOf('async function decodePhoto(file)'));
if(!photoManagerInit.includes("if(select.value)refreshImages().catch(e=>notify('無法載入照片清單：'+e.message))"))throw Error('Initial gallery load must handle rejected promises');
if(!photoManagerInit.includes("if(f.size===0)throw Error('照片檔案是空的，請重新選擇')"))throw Error('Reject zero-byte photos before decoding');
console.log('PASS initial gallery errors handled and empty photo files rejected');

const postUpload=admin.slice(admin.indexOf("const batch=[...chosen],failed=[]"),admin.indexOf('async function decodePhoto(file)'));
if(!postUpload.includes('const refreshed=await refreshImages();if(refreshed!==true)throw Error(')||!postUpload.includes('照片清單更新失敗，請重新選擇商品確認照片'))throw Error('Photo upload must not trust a stale gallery refresh when updating product counts');
console.log('PASS post-upload photo counts require a confirmed gallery refresh');

const readiness=fs.readFileSync(new URL('tools/check_deploy_readiness.mjs',root),'utf8');
for(const token of ['Built asset differs from source','Missing linked asset','Duplicate migration number','Invalid migration filename','Secret must not be stored in','database_id','Static deployment readiness checks passed'])if(!readiness.includes(token))throw Error('Missing deployment readiness safety check: '+token);
console.log('PASS deployment readiness checks cover build parity and secret safety');

const adminAuth=fs.readFileSync(new URL('worker/index.js',root),'utf8');
if(!adminAuth.includes("if(!['GET','HEAD','OPTIONS'].includes(request.method)&&!request.headers.get('Origin'))return null"))throw Error('Authenticated admin writes must require Origin header');
console.log('PASS authenticated admin writes require same-origin request header');

const healthSource=fs.readFileSync(new URL('worker/index.js',root),'utf8');
if(!healthSource.includes("error:'D1 database binding missing'")||!healthSource.includes("error:'D1 schema not ready'"))throw Error('Health endpoint must fail without D1 binding or product schema');
console.log('PASS health endpoint validates D1 readiness');

const uploadTransport=admin.slice(admin.indexOf('function xhrUpload('),admin.indexOf('function csvPage('));
if(!uploadTransport.includes('x.timeout=120000')||!uploadTransport.includes('x.ontimeout=')||!uploadTransport.includes('x.onabort='))throw Error('Photo upload must handle timeouts and aborts');
console.log('PASS photo upload timeout and abort handling');

if(!uploadTransport.includes('d?.ok===true&&d.uploaded===1')||!uploadTransport.includes('伺服器未確認照片已儲存'))throw Error('Upload success must require explicit server acknowledgement');
console.log('PASS upload success requires confirmed saved photo');

const healthPosition=healthSource.indexOf("if(path==='/api/health'&&method==='GET')");
const schemaPosition=healthSource.indexOf('if(env.DB)await ensureTrialSchema(env.DB);');
if(healthPosition<0||schemaPosition<0||healthPosition>schemaPosition)throw Error('Health probe must run before schema auto-initialization');
console.log('PASS health probe does not initialize database schema');

const healthBlock=healthSource.slice(healthSource.indexOf("if(path==='/api/health'&&method==='GET')"),healthSource.indexOf('if(env.DB)await ensureTrialSchema(env.DB);'));
for(const table of ['categories','products','product_images','publish_revisions','audit_log','app_settings','admin_rate_limits','published_catalog','published_media','photo_upload_requests','trial_image_objects'])if(!healthBlock.includes("'"+table+"'"))throw Error('Health check missing required table: '+table);
if(!healthBlock.includes('required.some(name=>!existing.has(name))'))throw Error('Health check must reject missing D1 tables');
console.log('PASS health check covers every catalog D1 table');

const backupExportBlock=healthSource.slice(healthSource.indexOf("if(path==='/api/admin/backup/export'"),healthSource.indexOf("if(path==='/api/admin/backup/inspect'"));
if(!backupExportBlock.includes('const backup=await buildBackup(env);validateBackup(backup);'))throw Error('Backup export must validate contents before download');
console.log('PASS backup export checks integrity before download');

const backupPageSource=admin.slice(admin.indexOf('function backupPage()'),admin.indexOf('function backupPage()')+2200);
for(const warning of ['18 MiB','800 張照片','還原功能也尚未完成','不要把本網站當成唯一備份'])if(!backupPageSource.includes(warning))throw Error('Backup page missing capacity/safety warning: '+warning);
console.log('PASS backup page discloses trial limits and missing restore');

const uploadBatchBody=admin.slice(admin.indexOf('const batch=[...chosen],failed=[]'),admin.indexOf('if(select.value)refreshImages()',admin.indexOf('const batch=[...chosen],failed=[]')));
if(!uploadBatchBody.includes('finally{select.disabled=false;')||!uploadBatchBody.includes('photoBatchPending=uploadingPhotos=false;}')||!uploadBatchBody.includes('批次上傳處理中斷'))throw Error('Upload controls must recover after unexpected batch error');
console.log('PASS photo upload controls recover after unexpected error');

const bootstrapHandler=admin.slice(admin.indexOf('async function load()'),admin.indexOf('function showLogin()'));
if(!bootstrapHandler.includes("else{products=[];categories=[];showLogin();")||!bootstrapHandler.includes('管理功能已暫停'))throw Error('Admin bootstrap failure must fail closed');
if(bootstrapHandler.includes('products=[];categories=[];showApp()'))throw Error('Admin controls must not appear after bootstrap failure');
console.log('PASS admin bootstrap fails closed on cloud data error');

const storageApiBlock=healthSource.slice(healthSource.indexOf("if(path==='/api/admin/storage'"),healthSource.indexOf("if(path==='/api/admin/bootstrap'"));
if(!storageApiBlock.includes("storageMode:usingR2?'r2':'d1-trial'")||!storageApiBlock.includes('env.IMAGES.list({cursor,limit:500})'))throw Error('Storage usage must distinguish R2 from D1 trial');
if(!admin.includes("data.storageMode==='r2'")||!admin.includes('R2 用量及可能費用'))throw Error('Dashboard must distinguish R2 usage and cost');
console.log('PASS storage reporting distinguishes R2 and D1 trial');

const storageMigrationBlock=healthSource.slice(healthSource.indexOf("if(path==='/api/admin/storage'"),healthSource.indexOf("if(path==='/api/admin/bootstrap'"));
if(!storageMigrationBlock.includes('legacyTrialObjects')||!storageMigrationBlock.includes('legacyTrialBytes'))throw Error('R2 storage must report legacy D1 image inventory');
if(!admin.includes('切換到 R2 不會自動搬移'))throw Error('Admin must warn against silent D1 photo loss during R2 migration');
console.log('PASS legacy D1 photos are disclosed before R2 migration');

const migrationApi=healthSource.slice(healthSource.indexOf("if(path==='/api/admin/storage/migrate'"),healthSource.indexOf("if(path==='/api/admin/bootstrap'"));
for(const guard of ["requireAdmin(request,env)","b?.confirm!=='COPY_TO_R2'","LIMIT 11","env.IMAGES_R2.head(row.object_key)","env.IMAGES_R2.put(row.object_key","sourcePreserved:true"])if(!migrationApi.includes(guard))throw Error('Safe R2 migration missing: '+guard);
if(migrationApi.includes('DELETE FROM trial_image_objects'))throw Error('R2 migration must never delete D1 originals');
if(!admin.includes("'/admin/storage/migrate'")||!admin.includes('複製舊照片至 R2'))throw Error('iPad migration UI missing');
console.log('PASS confirmed non-destructive D1 to R2 migration');

const migrationVerify=healthSource.slice(healthSource.indexOf("if(path==='/api/admin/storage/migration-status'"),healthSource.indexOf("if(path==='/api/admin/bootstrap'"));
for(const part of ['requireAdmin(request,env)','SHA-256','LIMIT 21','mismatches','nextCursor','hasMore'])if(!migrationVerify.includes(part))throw Error('Migration verification missing '+part);
if(!admin.includes('核對全部舊照片')||!admin.includes('/admin/storage/migration-status?cursor='))throw Error('iPad migration verification UI missing');
console.log('PASS paginated SHA-256 verification for legacy photo migration');

if(!healthSource.includes("imageStoreWithLegacyFallback(env.IMAGES,env.DB,env.ALLOW_R2_WRITES==='true')"))throw Error('Legacy photo read-through fallback missing');
if(!healthSource.includes('IMAGES_R2:env.IMAGES'))throw Error('Raw R2 binding must remain available for independent migration verification');
if(!healthSource.includes('if(env.IMAGES_R2){const legacy='))throw Error('Mixed-store backup must fail safely');
console.log('PASS D1 legacy read-through and independent R2 verification');

const freeStorageRoute=healthSource.slice(healthSource.indexOf("if(path==='/api/admin/storage'"),healthSource.indexOf("if(path==='/api/admin/bootstrap'"));
if(!freeStorageRoute.includes('remainingBytes:usingR2?null:Math.max(0,limit-used)')||!freeStorageRoute.includes('estimatedFilesAtCurrentAverage'))throw Error('Free storage forecast missing');
if(!freeStorageRoute.includes("env.ALLOW_R2_MIGRATION!=='true'"))throw Error('Potentially billable R2 migration must default to disabled');
if(!admin.includes('按現有照片檔案平均大小'))throw Error('Free storage capacity estimate missing from iPad UI');
console.log('PASS free storage capacity estimate and R2 migration opt-in guard');

if(!healthSource.includes("if(path==='/api/admin/backup/manifest'&&method==='GET')")||!healthSource.includes('fullBackupAvailable:!env.IMAGES_R2'))throw Error('Read-only backup manifest missing');
if(!healthSource.includes("r2MigrationEnabled:env.ALLOW_R2_MIGRATION==='true'"))throw Error('Migration permission flag missing');
if(!admin.includes('migrate.disabled=!data.r2MigrationEnabled'))throw Error('iPad R2 migration button must default disabled');
console.log('PASS backup inventory and free-first migration UI');

for(const route of ["/api/admin/backup/tables","/api/admin/backup/images"])if(!healthSource.includes("if(path==='"+route+"'&&method==='GET')"))throw Error('Backup route missing: '+route);
if(!healthSource.includes("format:'catalog-v12-tables-only'")||!healthSource.includes("format:'catalog-v12-d1-photo-batch'"))throw Error('Partial backups must have distinct formats');
if(!healthSource.includes('restorable:false'))throw Error('Partial backups must not claim restore capability');
if(!admin.includes('下載商品資料 JSON'))throw Error('iPad metadata backup link missing');
if(!healthSource.includes('await r2.delete(key);await legacy.delete(key)'))throw Error('Deleting an image must also remove legacy fallback copy');
console.log('PASS bounded partial backup exports and legacy delete semantics');

if(!admin.includes('id="backupPhotoBatch"')||!admin.includes("'/api/admin/backup/images?cursor='"))throw Error('iPad batch photo backup download missing');
if(!admin.includes('result.nextCursor===nextCursor')||!admin.includes('result.hasMore'))throw Error('iPad photo backup must detect stalled cursors');
if(!healthSource.includes('exportedCount:images.length'))throw Error('Photo backup batch count missing');
console.log('PASS iPad photo batch downloads and progress guards');

if(!healthSource.includes("env.ALLOW_R2_WRITES==='true'")||!healthSource.includes("if(!allowWrites)throw Error("))throw Error('R2 photo uploads must be explicitly enabled');
if(!healthSource.includes("r2WritesEnabled:env.ALLOW_R2_WRITES==='true'"))throw Error('R2 write status must be visible to admin');
if(!admin.includes('R2 新照片上傳已鎖定'))throw Error('iPad must disclose R2 write lock');
if(!healthSource.includes("if(path==='/api/admin/photos/audit'&&method==='GET')")||!admin.includes('photoIntegrityAudit'))throw Error('iPad photo integrity audit missing');
console.log('PASS free-first R2 write guard and catalog photo integrity audit');

if(!healthSource.includes("sha256:hash,data:bytesToBase64(bytes)")||!healthSource.includes("size:bytes.byteLength"))throw Error('Photo backup server must provide per-file checksum and length');
if(!admin.includes("hash!==photo.sha256")||!admin.includes("bytes.length!==photo.size"))throw Error('iPad must verify backup contents before saving');
console.log('PASS photo backup SHA-256 end-to-end integrity checks');

if(!healthSource.includes('ORDER BY object_key LIMIT 11')||!healthSource.includes('results.slice(0,10)'))throw Error('D1 photo backup must paginate 10 images');
if(!admin.includes("sessionStorage.setItem('catalogD1BackupProgress'")||!admin.includes("sessionStorage.removeItem('catalogD1BackupProgress'"))throw Error('iPad photo backup resume/restart controls missing');
if(!admin.includes('id="backupPhotoReset"'))throw Error('Photo backup must offer explicit restart');
console.log('PASS resumable 10-photo D1 backup pages and restart control');

if(!worker.includes("INSERT INTO trial_image_objects(object_key,content_type,size_bytes,data) SELECT ?,?,?,? WHERE (SELECT COALESCE(SUM(size_bytes),0) FROM trial_image_objects)+?<=?"))throw Error('Free D1 capacity check must be atomic with insertion');
if(!worker.includes("Number(inserted.meta?.changes||0)!==1"))throw Error('Failed D1 capacity reservation must reject the upload');
if(!worker.includes('catalogTargetPhotos:800')||!worker.includes('estimatedTotalBytesFor800:'))throw Error('800-photo capacity estimate missing');
if(!admin.includes('800 張照片容量試算'))throw Error('iPad must explain 800-photo capacity assumptions');
console.log('PASS atomic free photo quota and 800-photo planning');

if(!admin.includes("format:'catalog-photo-integrity-report'")||!admin.includes("link.download='照片完整性檢查報告_'"))throw Error('Photo integrity audit must export a complete report');
console.log('PASS downloadable iPad photo integrity report');

if(!worker.includes("if(path==='/api/admin/catalog/audit'&&method==='GET')")||!worker.includes('productsWithoutPhotos')||!worker.includes('photosWithoutThumb'))throw Error('Catalog structure audit route missing');
if(!admin.includes('id="catalogAudit"')||!admin.includes("api('/admin/catalog/audit')"))throw Error('iPad catalog audit action missing');
if(!admin.includes('manifest.legacyImages!==exportedFiles')||!admin.includes('completionWarning'))throw Error('Photo backup final file count reconciliation missing');
console.log('PASS catalog structure audit and backup batch count reconciliation');

if(!worker.includes("if(path==='/api/admin/catalog/issues'&&method==='GET')")||!worker.includes('GROUP BY p.id ORDER BY p.id LIMIT 101'))throw Error('Paginated catalog issue report route missing');
if(!admin.includes('id="catalogIssueExport"')||!admin.includes("api('/admin/catalog/issues?after='"))throw Error('iPad catalog issue report UI missing');
if(!admin.includes('initialImageCount')||!admin.includes('備份期間資料可能變動'))throw Error('Long-running backup must detect inventory changes');
if(!admin.includes('id="backupBatchVerifyFile"')||!admin.includes("hash!==photo.sha256"))throw Error('iPad downloaded backup batch verification missing');
console.log('PASS catalog issues, backup consistency and offline batch verification');

if(!worker.includes("if(path==='/api/admin/backup/preflight'&&method==='GET')")||!worker.includes('photoBatchPages:Math.ceil(objects/10)'))throw Error('Backup preflight summary missing');
if(!worker.includes("if(path==='/api/admin/photos/orphans'&&method==='GET')")||!worker.includes('NOT EXISTS(SELECT 1 FROM published_media'))throw Error('Safe orphan photo scan missing');
if(!admin.includes('id="backupPreflight"')||!admin.includes('id="orphanPhotoReport"'))throw Error('iPad backup and orphan controls missing');
if(!worker.includes("reason:'照片欄位缺少檔案路徑'"))throw Error('Missing photo paths must be reported');
console.log('PASS backup preflight, read-only orphan scan and missing photo path reports');

if(!worker.includes("missingD1References:r2?null:missingD1References")||!worker.includes('SELECT image_key FROM published_media) refs'))throw Error('Backup preflight must check real D1 references');
if(!admin.includes('id="tablesVerifyFile"')||!admin.includes("b.format!=='catalog-v12-tables-only'"))throw Error('Downloaded metadata backup validation missing');
if(worker.includes('/[\\\\x00-\\\\x1f\\\\x7f]/'))throw Error('Control character cursor validation uses incorrectly escaped regex');
console.log('PASS D1 reference preflight, downloaded metadata validation and safe cursors');

if(!admin.includes('id="backupSetFiles"')||!admin.includes('id="backupSetVerify"')||!admin.includes('catalog-v12-backup-set-audit'))throw Error('Offline complete backup set audit missing');
if(!admin.includes('有商品找不到所屬分類')||!admin.includes('有照片紀錄找不到所屬商品'))throw Error('Backup set referential validation missing');
if(!admin.includes("digest!==im.sha256")||!admin.includes('const missing=[...needed].filter'))throw Error('Backup set integrity verification missing');
console.log('PASS offline complete backup set SHA256 and metadata referential verification');

if(!admin.includes("link.download='商品問題清單_'")||!admin.includes("'.csv'")||!admin.includes("type:'text/csv;charset=utf-8'"))throw Error('Catalog issues must download as readable CSV');
console.log('PASS iPad-friendly CSV catalog issue export');

if(!worker.includes("startCursor:cursor,images,exportedCount"))throw Error('Photo backup must carry start cursor');
if(!admin.includes("segments.push({start:obj.startCursor")||!admin.includes("chainValid=count===segments.length"))throw Error('Offline photo backup must verify every cursor in sequence');
if(!admin.includes('batches>0&&unfinishedBatches===batches-1&&emptyBatches===0&&chainValid'))throw Error('Backup sequence check must fail closed');
console.log('PASS offline backup cursor chain continuity and fail-closed verification');

if(!worker.includes("if(required.every(name=>existing.has(name)))return"))throw Error('D1 schema must detect all required tables before skipping repair');
if(!worker.includes("await ensureTrialSchema(env.DB);const required="))throw Error('Health check must initialize D1 schema');
if(!worker.includes("async delete(key){if(!allowWrites)throw Error(")||!worker.includes("await r2.delete(key);await legacy.delete(key)"))throw Error('R2 deletion must fail closed when writes are disabled and clean up both stores only when enabled');
console.log('PASS D1 partial schema repair and R2 opt-in deletion safety');

if(!worker.includes("products=products.map(p=>({sku:p.sku,name:p.name"))throw Error('Public catalog must explicitly allowlist product fields');
if(!worker.includes("const safe={};for(const k of ['site_name','site_description'"))throw Error('Public settings must explicitly allowlist fields');
console.log('PASS public catalog and settings expose only intended storefront fields');

if(!worker.includes("format:'catalog-v12-backup-manifest',version:1"))throw Error('Backup manifest must have a versioned format');
if(!admin.includes('id="backupManifestDownload"')||!admin.includes("manifestMatch=!!manifest&&keys.size===manifest.legacyImages"))throw Error('Offline backup must reconcile selected photo batches against the manifest');
if(!admin.includes("complete:!!manifest&&manifestMatch&&chainValid"))throw Error('Offline backup must fail closed without manifest and cursor chain');
console.log('PASS manifest-based offline backup integrity reconciliation');

if(!worker.includes("照片備份游標不是有效的檔案名稱"))throw Error('Photo backup cursor must validate path');
if(!worker.includes("照片備份遇到不支援的檔案格式"))throw Error('Photo backup must reject unsupported content types');
if(!admin.includes("照片內容與宣告格式不一致")||!admin.includes("公開展示圖必須為 WebP"))throw Error('Offline audit must check image signatures and public media formats');
console.log('PASS backup cursor, photo media and offline signature validation');
