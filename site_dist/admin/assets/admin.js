(()=>{
 const $=s=>document.querySelector(s), loginView=$('#loginView'),appView=$('#appView'),content=$('#pageContent');
 let uploadingPhotos=false,selectedPhotoProduct='',products=[],categories=[],publishedSkus=[],pendingSkus=[],publishedCount=0,pendingCount=0,settingsPending=false,page='dashboard',toastTimer;
 const demoProducts=[{id:1,sku:'DEMO-001',name:'示範產品 A',category:'未分類',status:'draft',photos:2},{id:2,sku:'DEMO-002',name:'示範產品 B',category:'未分類',status:'active',photos:4},{id:3,sku:'DEMO-003',name:'示範產品 C',category:'未分類',status:'archived',photos:1}];
 async function api(path,opts={}){const r=await fetch('/api'+path,{credentials:'same-origin',...opts,headers:{...(opts.body instanceof FormData?{}:{'Content-Type':'application/json'}),...(opts.headers||{})}});let data={};try{data=await r.json()}catch{}if(!r.ok)throw Error(`${data.error||'連線錯誤'} (${r.status})`);return data;}
 function notify(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2600)}
 async function load(){try{const d=await api('/admin/bootstrap');products=d.products||[];categories=d.categories||[];publishedSkus=d.publishedSkus||[];pendingSkus=d.pendingSkus||[];publishedCount=d.publishedCount||0;pendingCount=d.pendingCount||0;settingsPending=!!d.settingsPending;showApp();render()}catch(e){if(e.message.includes('401')||e.message.includes('Unauthorized'))showLogin();else{products=[];categories=[];showLogin();$('#loginError').textContent='無法確認雲端商品資料，管理功能已暫停。請稍後重新登入：'+e.message;}}}
 function showLogin(){loginView.hidden=false;appView.hidden=true}
 function showApp(){loginView.hidden=true;appView.hidden=false}
 let loginInFlight=false;
 $('#loginForm').addEventListener('submit',async e=>{e.preventDefault();if(loginInFlight)return;loginInFlight=true;const submit=$('#loginForm').querySelector('[type="submit"]');if(submit)submit.disabled=true;$('#loginError').textContent='';try{await api('/login',{method:'POST',body:JSON.stringify({username:$('#username').value,password:$('#password').value})});$('#password').value='';await load()}catch(err){$('#loginError').textContent=err.message.includes('(429)')?'登入暫時鎖定，請至少等 15 分鐘再試一次；反覆按登入不會加快解除。':err.message.includes('(401)')?'帳號或密碼未通過雲端驗證。若帳號為 admin 且密碼確定無誤，請停止重試，檢查 Cloudflare 的 ADMIN_PASSWORD_HASH 是否已儲存並部署；單純修改 GitHub 程式不會更改這項密碼設定。':err.message}finally{loginInFlight=false;if(submit)submit.disabled=false}});
 $('#logoutBtn').addEventListener('click',async()=>{googlePhotosAccess=null;try{await api('/logout',{method:'POST',body:'{}'})}catch{}showLogin()});
 $('#menuBtn').addEventListener('click',()=>$('.sidebar').classList.toggle('open'));
 $('#mainNav').addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(!b)return;if(uploadingPhotos){notify('照片上傳中，請等候完成');return;}page=b.dataset.page;document.querySelectorAll('.nav-item').forEach(x=>x.classList.toggle('active',x===b));$('.sidebar').classList.remove('open');render()});
 let googleIdentity, googlePhotosAccess=null;
 function loadGoogleIdentity(){
  if(window.google?.accounts?.oauth2)return Promise.resolve();
  googleIdentity ||= new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.src='https://accounts.google.com/gsi/client';
   script.async=true;
   script.onload=resolve;
   script.onerror=()=>{script.remove();reject(Error('Google 登入服務暫時無法載入'));};
   document.head.append(script);
  }).catch(e=>{googleIdentity=null;throw e;});
  return googleIdentity;
 }

 function setupGooglePhotos(select,limit,occupied,onPhotos){
  const start=$('#googlePhotos'),open=$('#googlePhotosOpen'),read=$('#googlePhotosRead'),status=$('#googlePhotosStatus');
  let auth,token='',session='',target='';
  const call=(payload,accessToken=token)=>api('/admin/google-photos/picker',{
   method:'POST',headers:{'X-Google-Photos-Token':accessToken},body:JSON.stringify(payload)
  });
  function clearSession(){
   if(session)call({action:'close',id:session}).catch(()=>{});
   session='';token='';open.hidden=true;read.hidden=true;
  }
  select.addEventListener('change',()=>{
   clearSession();
   start.disabled=!auth;
   status.textContent='';
  });
  api('/admin/google-photos/config').then(async({clientId})=>{
   if(!start.isConnected)return;
   if(!clientId){status.textContent='Google 相簿尚未連接。';return;}
   await loadGoogleIdentity();
   if(!start.isConnected)return;
   auth=window.google.accounts.oauth2.initTokenClient({
    client_id:clientId,
    scope:'https://www.googleapis.com/auth/photospicker.mediaitems.readonly',
    error_callback:()=>{if(start.isConnected){start.disabled=false;status.textContent='Google 登入視窗未完成，請重試。';}},
    callback:result=>{
     if(!result.access_token){
      googlePhotosAccess=null;
      status.textContent='Google 相簿授權未完成。';
      start.disabled=false;
      return;
     }
     googlePhotosAccess={token:result.access_token,expires:Date.now()+Math.max(0,Number(result.expires_in||0)-30)*1000};
     openSession(result.access_token);
    }
   });
   start.disabled=false;
  }).catch(e=>{status.textContent=e.message;});
  async function openSession(accessToken){
   if(!start.isConnected||target!==select.value)return;
   token=accessToken;
   const requestedTarget=target;
   try{
    const resultSession=await call({action:'create',limit},accessToken);
    if(!start.isConnected||requestedTarget!==select.value||token!==accessToken){
     call({action:'close',id:resultSession.id},accessToken).catch(()=>{});
     return;
    }
    session=resultSession.id;open.href=resultSession.pickerUri;
    open.hidden=false;read.hidden=false;
    status.textContent='點「開啟 Google 相簿」挑照片，完成後回來點「讀取已選照片」。';
   }catch(e){
    if(googlePhotosAccess?.token===accessToken&&e.message.includes('授權'))googlePhotosAccess=null;
    status.textContent=e.message;
   }
   finally{if(start.isConnected)start.disabled=false;}
  }
  start.addEventListener('click',()=>{
   if(!select.value){status.textContent='請先選擇商品或新增一批照片。';return;}
   if(uploadingPhotos)return;
   clearSession();target=select.value;start.disabled=true;
   if(googlePhotosAccess?.expires>Date.now()){
    status.textContent='正在開啟 Google 相簿…';
    openSession(googlePhotosAccess.token);
    return;
   }
   status.textContent='請在 Google 視窗中授權選取照片。';
   try{auth.requestAccessToken();}
   catch(e){start.disabled=false;status.textContent='無法開啟 Google 登入，請重試。';}
  });
  read.addEventListener('click',async()=>{
   if(!session||target!==select.value||uploadingPhotos)return;
   const id=session,accessToken=token;
   read.disabled=start.disabled=uploadingPhotos=true;
   select.disabled=true;$('#photoFiles').disabled=true;
   try{
    status.textContent='正在讀取 Google 相簿選取結果…';
    const result=await call({action:'read',id},accessToken);
    if(!result.ready){status.textContent='請先在 Google 相簿按「完成」，再回來讀取。';return;}
    if(result.photos.length+occupied()>limit){
     status.textContent='加入後會超過 '+limit+' 張，請重新選取較少的照片。';
     return;
    }
    const files=[];
    let failed=0;
    for(const photo of result.photos){
     status.textContent='正在讀取 Google 照片 '+(files.length+failed+1)+'／'+result.photos.length;
     try{
      const response=await fetch('/api/admin/google-photos/picker',{
       method:'POST',credentials:'same-origin',
       headers:{'Content-Type':'application/json','X-Google-Photos-Token':accessToken},
       body:JSON.stringify({action:'image',baseUrl:photo.baseUrl})
      });
      if(!response.ok)throw Error('照片讀取失敗');
      const blob=await response.blob();
      if(!blob.size)throw Error('照片內容是空的');
      files.push(new File([blob],photo.name||'Google 相簿照片',{type:blob.type}));
     }catch{failed++;}
    }
    if(failed){
     status.textContent='有 '+failed+' 張照片讀取失敗。請按「讀取已選照片」重試這批。';
     return;
    }
    if(files.length)onPhotos(files);
    status.textContent=files.length?'已加入 '+files.length+' 張照片，請確認後再上傳。':'沒有讀到可上傳的照片，請重新選取。';
    if(result.skipped)status.textContent+=' 已略過 '+result.skipped+' 個影片。';
    clearSession();
   }catch(e){status.textContent=e.message;}
   finally{read.disabled=start.disabled=uploadingPhotos=false;select.disabled=false;$('#photoFiles').disabled=false;}
  });
 }

 function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
 function intro(title,desc,action=''){return `<div class="page-intro"><div><h2>${title}</h2><p>${desc}</p></div>${action}</div>`}
 function stat(label,num,sub){return `<div class="stat-card"><span>${label}</span><strong>${num}</strong><small>${sub}</small></div>`}
 function productStatus(p){const live=publishedSkus.includes(p.sku),pending=pendingSkus.includes(p.sku);if(p.status==='active')return pending?(live?'修改待發布':'待發布上架'):'已公開';if(p.status==='archived')return live?'待發布下架':'已下架';return live?'待發布下架':(p.photos?'尚未公開':'待上傳照片')}
 function render(){const names={dashboard:'總覽',products:'產品管理',categories:'分類管理',photos:'照片管理',statistics:'瀏覽統計',clearance:'特價專區',import:'CSV 匯入／匯出',publish:'預覽與發布',backup:'備份與還原',settings:'系統設定',orders:'訂單管理'};$('#pageTitle').textContent=names[page];if(page==='dashboard')dashboard();else if(page==='products')productPage();else if(page==='categories')categoryPage();else if(page==='photos')photoPage();else if(page==='clearance')photoPage(true);else if(page==='statistics')statisticsPage();else if(page==='import')csvPage();else if(page==='publish')publishPage();else if(page==='backup')backupPage();else if(page==='settings')settingsPage();else if(page==='orders')orderPage()}
 async function statisticsPage(){
  content.innerHTML=intro('瀏覽統計','瀏覽每次開啟或重整都計一次。收藏是按下收藏的累計次數。')+'<section class="panel" id="statisticsResults" aria-live="polite">載入統計中…</section>';
  const output=$('#statisticsResults');
  try{
   const {days,favorites}=await api('/admin/statistics');
   if(!output.isConnected)return;
   const total=key=>days.reduce((sum,day)=>sum+day[key],0);
   output.innerHTML='<h3>近 7 天瀏覽次數</h3><div class="table-wrap"><table><thead><tr><th>日期</th><th>一般型錄</th><th>特價專區</th></tr></thead><tbody>'+
    days.map(day=>`<tr><td>${esc(day.day)}</td><td>${day.catalog}</td><td>${day.sale}</td></tr>`).join('')+
    `<tr><th>合計</th><td>${total('catalog')}</td><td>${total('sale')}</td></tr></tbody></table></div><h3>商品收藏排行</h3>`+
    (favorites.length?'<div class="table-wrap"><table><thead><tr><th>商品編號</th><th>收藏次數</th></tr></thead><tbody>'+
     favorites.map(item=>`<tr><td>${esc(item.sku==='2'&&item.name==='2596'?'2596':item.sku)}</td><td>${item.count}</td></tr>`).join('')+'</tbody></table></div>':'<p>目前還沒有收藏紀錄。</p>');
  }catch(e){output.textContent='統計暫時無法載入：'+e.message;}
 }
 function dashboard(){const total=products.length,draft=products.filter(p=>p.status==='draft').length,arch=products.filter(p=>p.status==='archived').length;content.innerHTML=intro('型錄營運概況','產品、上架狀態與管理工作一覽')+`<div class="stats">${stat('全部產品',total,'目前資料筆數')}${stat('公開版產品',publishedCount,'訪客目前可瀏覽')}${stat('待發布變更',pendingCount,'包含網站設定；確認發布後才生效')}${stat('草稿／下架',draft+arch,'尚未公開或已設定下架')}</div><div class="dashboard-grid"><section class="panel"><h3>快速開始</h3><div class="quick-actions"><button class="primary" data-action="add">＋ 新增產品</button><button class="soft-btn" data-goto="products">管理產品</button><button class="soft-btn" data-goto="publish">檢查發布</button></div><p>新增或修改產品後，資料會先保留為草稿；必須經過預覽及人工確認，才會更新公開型錄。</p></section><section class="panel"><h3>系統準備狀態</h3><div class="feature-list"><div class="feature-row"><span class="feature-icon">✓</span><div><b>iPad／手機管理版面</b><p>響應式介面已建立</p></div></div><div class="feature-row"><span class="feature-icon">◷</span><div><b>雲端資料服務</b><p>登入後可讀取資料；實際連線狀態以操作結果為準</p></div></div><div class="feature-row"><span class="feature-icon">◷</span><div><b>照片、備份及發布</b><p>可進行測試；正式備份還原與容量驗收尚未完成</p></div></div></div></section></div><section class="panel" style="margin-top:15px"><h3>網站上線自我檢查</h3><p id="liveHealthStatus" role="status" aria-live="polite">正在確認公開網站與資料庫…</p><button id="refreshLiveHealth" class="outline-btn" type="button">重新檢查網站</button><a class="outline-btn" href="/" target="_blank" rel="noopener noreferrer">開啟客人看到的網站</a><button id="copyCatalogLink" class="outline-btn" type="button">複製客人網址</button><p class="muted">此處只檢查連線及公開資料，不能代替照片上傳、備份還原及 iPad 實機驗收。</p></section><section class="panel" style="margin-top:15px"><h3>照片儲存用量</h3><p id="storageStatus" class="muted">正在讀取…</p></section><section class="panel" style="margin-top:15px"><h3>最近產品</h3>${productTable(products.slice(0,5))}</section>`;bindActions();storageStatus();$('#refreshLiveHealth')?.addEventListener('click',checkLiveHealth);$('#copyCatalogLink')?.addEventListener('click',async()=>{try{const url=location.origin+'/';if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(url);else{const box=document.createElement('textarea');box.value=url;document.body.appendChild(box);box.select();let copied=false;try{copied=document.execCommand('copy')}finally{box.remove()}if(!copied)throw Error('無法自動複製')}notify('客人網址已複製，可貼到 LINE 分享')}catch(e){notify('無法複製，請直接開啟客人網站後使用 Safari 分享')}});checkLiveHealth()}
 async function checkLiveHealth(){
 const node=$('#liveHealthStatus');if(!node)return;node.textContent='正在檢查網站…';
 try{
  const [health,publicProducts,publicSettings]=await Promise.all([
   fetch('/api/health',{cache:'no-store',credentials:'same-origin'}),
   fetch('/catalog/products.json',{cache:'no-store',credentials:'same-origin'}),
   fetch('/catalog/settings.json',{cache:'no-store',credentials:'same-origin'})
  ]);
  if(!health.ok||!publicProducts.ok||!publicSettings.ok)throw Error('網站或資料庫回應異常');
  const [status,items,settings]=await Promise.all([health.json(),publicProducts.json(),publicSettings.json()]);
  if(status.ok!==true||status.service!=='catalog-api'||!Array.isArray(items)||!settings||typeof settings!=='object'||Array.isArray(settings))throw Error('網站資料格式不正確');
  if($('#liveHealthStatus')===node)node.textContent='✓ 網站與資料庫連線正常，公開型錄目前有 '+items.length+' 款商品。請再測試 iPad 照片上傳及客人手機瀏覽。';
 }catch(e){if($('#liveHealthStatus')===node)node.textContent='⚠️ 上線檢查未通過：'+e.message+'。請先確認 Cloudflare 部署與資料庫。'}
 }
 async function storageStatus(){try{const data=await api('/admin/storage');const node=$('#storageStatus');if(!node)return;const used=(data.bytes/1048576).toFixed(1);if(data.storageMode==='r2'){node.textContent='照片儲存：Cloudflare R2，已使用 '+used+' MiB（'+data.objects+' 個檔案）。'+(data.r2WritesEnabled?'R2 寫入已被明確啟用，可能產生費用。':'免費優先：R2 新照片上傳已鎖定，不會自動產生寫入。')+'R2 用量及可能費用請到 Cloudflare 帳務頁確認；本頁不代表免費或無限容量。'+(data.legacyTrialObjects?' ⚠️ 偵測到 D1 測試儲存尚有 '+data.legacyTrialObjects+' 個舊照片檔案（'+(data.legacyTrialBytes/1048576).toFixed(1)+' MiB）；切換到 R2 不會自動搬移，請勿刪除原資料，必須先完成照片遷移及核對。':'');if(data.legacyTrialObjects){const migrate=document.createElement('button');migrate.className='outline-btn';migrate.textContent=data.r2MigrationEnabled?'複製舊照片至 R2（不刪原檔）':'R2 搬移未啟用（免費優先）';migrate.disabled=!data.r2MigrationEnabled;migrate.addEventListener('click',async()=>{if(!confirm('確定開始將 D1 舊照片複製到 R2？此操作不刪除原檔，但可能產生 R2 用量費用。'))return;migrate.disabled=true;let cursor='',total=0;try{for(let page=0;page<200;page++){const result=await api('/admin/storage/migrate',{method:'POST',body:JSON.stringify({confirm:'COPY_TO_R2',cursor})});total+=result.copied||0;if(!result.ok)throw Error((result.failures||[]).map(x=>x.key+'：'+x.error).join('；')||'搬移失敗');migrate.textContent='已複製 '+total+' 個檔案，正在核對…';if(!result.hasMore){notify('照片複製完成，原檔仍保留；請核對網站照片');await storageStatus();return}if(!result.nextCursor||result.nextCursor===cursor)throw Error('搬移進度未前進');cursor=result.nextCursor}throw Error('已達本次操作批次上限，尚未全部完成，請勿刪除原檔')}catch(e){notify('照片複製未完成：'+e.message);migrate.textContent='複製未完成，請重新執行';migrate.disabled=false}});node.append(document.createTextNode(' '),migrate);const verify=document.createElement('button');verify.className='outline-btn';verify.textContent='核對全部舊照片';verify.addEventListener('click',async()=>{verify.disabled=true;let cursor='',checked=0,verified=0,errors=[];try{for(let page=0;page<1000;page++){const result=await api('/admin/storage/migration-status?cursor='+encodeURIComponent(cursor));checked+=result.checked;verified+=result.verified;errors.push(...(result.mismatches||[]));verify.textContent='核對中：'+checked+' / '+result.total+' 個';if(!result.hasMore){verify.textContent=errors.length?'核對發現 '+errors.length+' 個問題':'核對完成：'+verified+' 個檔案一致';notify(errors.length?'有照片未通過核對，請勿刪除 D1 原檔':'全部舊照片已核對，D1 原檔仍保留');return}if(!result.nextCursor||result.nextCursor===cursor)throw Error('核對進度未前進');cursor=result.nextCursor}throw Error('核對批次超過上限')}catch(e){verify.textContent='核對中斷：'+e.message;notify('核對未完成，請稍後重試')}finally{verify.disabled=false}});node.append(document.createTextNode(' '),verify);}}else{const max=(data.limitBytes/1048576).toFixed(0);node.textContent='照片儲存：D1 測試版 '+used+' / '+max+' MiB（'+data.percent+'%，'+data.objects+' 個檔案）'+(data.warning?'；已達用量警告門檻，請先備份及整理照片':'')+'。剩餘約 '+(data.remainingBytes/1048576).toFixed(1)+' MiB'+(data.estimatedFilesAtCurrentAverage===null?'；目前沒有足夠的照片樣本可以估算容量':'；按現有照片檔案平均大小，估計還可放 '+data.estimatedFilesAtCurrentAverage+' 個檔案（非商品數）')+'。'+(data.estimatedTotalBytesFor800===null?'800 張照片容量：目前沒有足夠樣本，尚不能判斷。':'800 張照片容量試算：假設每張商品照片存 3 個同等平均大小的檔案，預估共 '+(data.estimatedTotalBytesFor800/1048576).toFixed(1)+' MiB；'+(data.estimated800Fits?'依目前平均大小可能放得下，但仍須實測。':'超過 200 MiB 安全上限，需減少照片大小或調整免費儲存方案。'))+' 不會自動開通付費儲存。';}}catch(e){const node=$('#storageStatus');if(node)node.textContent='暫時無法讀取照片儲存用量：'+e.message;}}
 function productTable(rows,clearance=false){if(!rows.length)return '<div class="empty-state">目前沒有產品資料。請先新增產品。</div>';return `<div class="table-wrap"><table><thead><tr><th>產品編號</th><th>產品名稱</th><th>分類</th><th>狀態</th><th>照片</th><th>操作</th></tr></thead><tbody>${rows.map(p=>`<tr><td><b>${clearance?'批次 '+p.id:esc(p.sku)}</b></td><td>${esc(p.name)}${p.preorder?' <span class="pill">限量預售</span>':''}</td><td>${esc(p.category||'未分類')}</td><td><span class="pill ${p.status==='active'?'active':(p.status==='archived'?'archived':'draft')}">${esc(productStatus(p))}</span></td><td>${p.photos||0} 張</td><td><button class="soft-btn" data-edit="${p.id}">編輯</button>${publishedSkus.includes(p.sku)?` <button class="soft-btn" data-archive="${p.id}">下架</button>`:p.photos?` <button class="soft-btn" data-publish="${p.id}">公開</button>`:''}${p.status==='archived'&&!publishedSkus.includes(p.sku)?` <button class="text-btn danger" data-delete-product="${p.id}">永久刪除</button>`:''}${clearance&&p.status!=='archived'&&!publishedSkus.includes(p.sku)?` <button class="soft-btn" data-archive="${p.id}">下架</button>`:''}</td></tr>`).join('')}</tbody></table></div>`}
 function productPage(){content.innerHTML=intro('產品管理','照片全部上傳成功後，商品會直接公開。','<button class="primary" data-action="add">＋ 新增產品</button>')+`<div class="toolbar"><input id="productSearch" class="search" type="search" placeholder="搜尋產品編號、名稱或分類"><span class="pill">共 ${products.length} 款</span><a class="soft-btn" href="/admin/catalog-preview" target="_blank" rel="noopener">型錄顯示預覽</a></div><div id="productTable">${productTable(products)}</div>`;$('#productSearch').addEventListener('input',e=>{const q=e.target.value.toLowerCase();$('#productTable').innerHTML=productTable(products.filter(p=>[p.sku,p.name,p.category].join(' ').toLowerCase().includes(q)));bindEdit()});bindActions()}
 function categoryPage(){content.innerHTML=intro('分類管理','管理產品大分類與系列。','<button class="primary" data-action="addcat">＋ 新增分類</button>')+`<section class="panel">${categories.length?categories.map(c=>`<div class="feature-row"><span class="feature-icon">▧</span><div><b>${esc(c.name)}</b><p>${products.filter(p=>p.category===c.name).length} 款產品</p></div></div>`).join(''):'<div class="empty-state">尚無分類資料。</div>'}</section>`;bindActions()}
 function publishPage(){content.innerHTML=intro('預覽與發布','先建立快照並檢查，再由你親自確認更新公開型錄。')+`<div class="notice">儲存產品資料不會自動改變公開型錄。只有按下「確認發布」後，新的產品清單與照片才會成為公開版本。</div><section class="panel"><h3>發布檢查</h3><p>系統會檢查所有預計上架產品是否有照片、展示圖與縮圖是否存在，並建立私有預覽快照。</p><button id="preparePublish" class="primary">建立預覽並檢查</button><div id="publishPreview"></div></section><section class="panel" style="margin-top:15px"><h3>最近發布紀錄</h3><div id="publishHistory" class="muted">載入中…</div></section>`;
  $('#preparePublish').addEventListener('click',async()=>{const b=$('#preparePublish');b.disabled=true;b.textContent='正在檢查…';$('#publishPreview').innerHTML='';try{const r=await api('/admin/publish/prepare',{method:'POST',body:'{}'});const p=r.preview.products||[];$('#publishPreview').innerHTML=`<div class="notice" style="margin-top:18px">檢查通過。預計公開 <b>${r.total}</b> 款產品；新增 ${r.added.length} 款、下架／移除 ${r.removed.length} 款。這一步尚未改變公開網站。</div><div class="table-wrap"><table><thead><tr><th>產品編號</th><th>產品名稱</th><th>分類</th><th>照片數</th></tr></thead><tbody>${p.map(x=>`<tr><td>${esc(x.sku)}</td><td>${esc(x.name)}</td><td>${esc(x.category)}</td><td><div class="photo-gallery-grid">${x.images.map((im,i)=>`<article class="photo-thumb"><img src="/api/admin/publish/photo/${esc(im.thumb_key)}" alt="${esc(im.alt)}" loading="lazy"><b>${i===0?'封面':i+1}</b></article>`).join('')}</div></td></tr>`).join('')||'<tr><td colspan="4">目前沒有上架產品</td></tr>'}</tbody></table></div><div class="modal-actions"><button id="confirmPublish" class="primary">確認發布這個版本</button></div>`;$('#confirmPublish').addEventListener('click',async()=>{if(!confirm(`最後確認：要將 ${r.total} 款產品更新到公開型錄嗎？此動作會讓訪客看到新版本。`))return;const c=$('#confirmPublish');c.disabled=true;c.textContent='發布中…';try{await api('/admin/publish/confirm',{method:'POST',body:JSON.stringify({revision:r.revision,confirm:true})});await load();const result=$('#publishPreview');if(result)result.innerHTML='<div class="success-note">發布成功。公開型錄已更新。</div>';notify('公開型錄已更新')}catch(e){c.disabled=false;c.textContent='確認發布這個版本';notify('發布失敗：'+e.message)}})}catch(e){$('#publishPreview').innerHTML=`<div class="notice">檢查未通過：${esc(e.message)}</div>`}finally{b.disabled=false;b.textContent='重新建立預覽並檢查'}});
  api('/admin/publish/history').then(r=>{$('#publishHistory').innerHTML=r.revisions.length?`<div class="table-wrap"><table><thead><tr><th>版本</th><th>狀態</th><th>建立時間</th></tr></thead><tbody>${r.revisions.map(x=>`<tr><td>${esc(x.revision.slice(0,12))}…</td><td><span class="pill ${x.status==='published'?'active':'draft'}">${x.status==='published'?'已發布':'待確認'}</span></td><td>${esc(x.created_at)}</td></tr>`).join('')}</tbody></table></div>`:'尚無發布紀錄'}).catch(e=>$('#publishHistory').textContent=e.message)
 }
 function clearanceFileNumber(value){
 const filename=String(value||'').slice(0,255).normalize('NFKC');
 const stem=filename.replace(/\.[^.]+$/,'');
 if(/^[0-9]+$/.test(stem))return stem;
 const match=stem.match(/(?:^|[^0-9])([0-9]{3})[-_–— ]*([0-9]{4})(?![0-9])/);
 return match?match[1]+'-'+match[2]:'';
}
 const compareClearanceNumbers=(a,b)=>{
  if(!a||!b)return Number(!a)-Number(!b);
  return a.localeCompare(b,'en',{numeric:true});
 };
 function clearancePricing(select) {
  const panel=document.createElement('section');
  panel.className='panel';
  panel.innerHTML='<h3>批次核對特價</h3><p>選擇已上傳的批次，辨識圖片右側的價格。核對價格後按「確認並儲存整批」。不確定的價格先留空。</p><button type="button" data-read>載入這批照片</button> <button type="button" data-ocr disabled>辨識右側特價</button><button type="button" class="primary" data-save disabled>確認並儲存整批</button><p role="status"></p><div data-rows></div><button type="button" class="primary" data-save disabled>確認並儲存整批</button><p data-save-status></p>';
  content.append(panel);
  const rows=panel.querySelector('[data-rows]');
  const setStatus=message=>panel.querySelectorAll('[role=status], [data-save-status]').forEach(node=>node.textContent=message);
  const read=panel.querySelector('[data-read]'), ocr=panel.querySelector('[data-ocr]');
  const saveButtons=panel.querySelectorAll('[data-save]');
  const disableSave=disabled=>saveButtons.forEach(button=>button.disabled=disabled);
  const setSaveLabel=(label='確認並儲存整批')=>saveButtons.forEach(button=>button.textContent=label);
  rows.addEventListener('input',()=>setSaveLabel());
  let batch='', images=[];
  const current=()=>panel.isConnected && select.value===batch;
  select.addEventListener('change',()=>{
   batch=''; images=[]; rows.replaceChildren(); setStatus(''); setSaveLabel(); ocr.disabled=true; disableSave(ocr.disabled);
  });
  read.onclick=async()=>{
   if(!select.value){setStatus('請先選擇特價批次。');return;}
   batch=select.value;
   const requested=batch;
   read.disabled=ocr.disabled=true; disableSave(ocr.disabled);
   rows.replaceChildren();
   setSaveLabel();
   try{
    const data=await api('/admin/clearance/'+batch+'/prices');
    if(!current() || batch!==requested)return;
    images=data.images;
    for(const im of images){
     const row=document.createElement('fieldset');
     row.dataset.id=im.id;
     row.innerHTML='<legend>'+esc(im.name)+'</legend><div class="clearance-photo-edit"><img width="140" alt="'+esc(im.name)+'" src="'+esc(im.preview)+'"><button class="edit-clearance" type="button">編輯</button></div><div class="clearance-editor-fields" hidden><label>特價（元）<input name="price" type="number" inputmode="numeric" min="1" max="1000000" value="'+esc(im.offer?.price ?? '')+'"></label><label>尺寸<input name="series" maxlength="80" value="'+esc(im.offer?.series ?? '')+'"></label><label>顏色<input name="specification" maxlength="80" value="'+esc(im.offer?.specification ?? '')+'"></label></div><small></small>';
     const numberLabel=document.createElement('label'); numberLabel.textContent='商品編號'; const numberInput=document.createElement('input'); numberInput.name='number'; numberInput.maxLength=80; numberInput.value=im.offer?.number || im.name.replace(/^特價照片 ?/,''); numberLabel.append(numberInput); const editor=row.querySelector('.clearance-editor-fields'); editor.prepend(numberLabel);
     row.querySelector('small').textContent=im.offer?'已開放購買':'尚未開放購買';
     const editButton=row.querySelector('.edit-clearance');
     editButton.onclick=()=>{editor.hidden=false;editButton.hidden=true;numberInput.focus();};
     const single=document.createElement('button');
     single.type='button'; single.className='save-clearance'; single.textContent='儲存';
     single.onclick=()=>saveBatch(row);
     editor.append(single);
     rows.append(row);
    }
    setStatus('已載入 '+images.length+' 張照片。');
    ocr.disabled=!images.length; disableSave(ocr.disabled);
   }catch(e){if(current())setStatus(e.message);}
   finally{read.disabled=false;}
  };
  ocr.onclick=async()=>{
   const requested=batch;
   let frame;
   setSaveLabel();
   ocr.disabled=read.disabled=true; disableSave(ocr.disabled);
   try{
    // Opaque sandbox keeps the OCR library away from the admin session.
    frame=document.createElement('iframe');
    frame.hidden=true;
    frame.setAttribute('sandbox','allow-scripts');
    frame.srcdoc=`<script src="https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js"></script><script>
     let worker;
     addEventListener('message',async e=>{
      if(e.source!==parent)return;
      try{
       worker ||= await Tesseract.createWorker('eng',1,{workerPath:'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1',langPath:'https://tessdata.projectnaptha.com/4.0.0_fast'});
       await worker.setParameters({tessedit_char_whitelist:'0123456789',tessedit_pageseg_mode:e.data.masked?'8':'7'});
       const {data:price}=await worker.recognize(e.data.priceImage);
       await worker.setParameters({tessedit_char_whitelist:'FSMLX2345-',tessedit_pageseg_mode:'7'});
       const {data:size}=await worker.recognize(e.data.sizeImage);
       parent.postMessage({id:e.data.id,price:price.text.trim(),priceConfidence:price.confidence,size:size.text.trim(),sizeConfidence:size.confidence},'*');
      }catch{parent.postMessage({id:e.data.id,error:true},'*');}
     });
    <\/script>`;
    const loaded=new Promise(resolve=>frame.addEventListener('load',resolve,{once:true}));
    panel.append(frame);
    await loaded;
    let candidates=0;
    for(const [index,row] of [...rows.children].entries()){
     if(!current() || batch!==requested)return;
     const price=row.querySelector('[name=price]');
     const series=row.querySelector('[name=series]');
     if(price.value && series.value)continue;
     setStatus('正在辨識第 '+(index+1)+' 張，共 '+images.length+' 張…');
     const im=row.querySelector('img');
     await im.decode();
     function crop(top,bottom,maskPurple=false){
      const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
      const x=Math.floor(im.naturalWidth*.70), y=Math.floor(im.naturalHeight*top);
      const width=im.naturalWidth-x, height=Math.ceil(im.naturalHeight*bottom)-y;
      if(maskPurple){
       const ink=document.createElement('canvas'); ink.width=width; ink.height=height;
       const inkContext=ink.getContext('2d');
       inkContext.drawImage(im,x,y,width,height,0,0,width,height);
       const pixels=inkContext.getImageData(0,0,width,height);
       let left=width,right=-1,top=height,bottom=-1;
       for(let row=0;row<height;row++){
        for(let col=0;col<width;col++){
         const offset=(row*width+col)*4;
         const [red,green,blue]=pixels.data.subarray(offset,offset+3);
         const purple=red>green+13 && blue>green+10 && green<120;
         pixels.data.fill(purple?0:255,offset,offset+3);
         if(!purple)continue;
         left=Math.min(left,col); right=Math.max(right,col);
         top=Math.min(top,row); bottom=Math.max(bottom,row);
        }
       }
       if(right-left>=15 && bottom-top>=5){
        inkContext.putImageData(pixels,0,0);
        const w=right-left+1,h=bottom-top+1;
        canvas.width=w*3+40; canvas.height=h*3+40;
        ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(ink,left,top,w,h,20,20,w*3,h*3);
        return {image:canvas.toDataURL('image/png'),masked:true};
       }
      }
      canvas.width=width*3+30; canvas.height=height*3+30;
      ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(im,x,y,width,height,15,15,width*3,height*3);
      return {image:canvas.toDataURL('image/png'),masked:false};
     }
     const priceCrop=crop(.11,.25,true);
     const result=await new Promise((resolve,reject)=>{
      const id=crypto.randomUUID();
      const timer=setTimeout(()=>{window.removeEventListener('message',receive);reject(Error('辨識逾時，可重試或直接填價'));},40000);
      function receive(event){
       if(event.source!==frame.contentWindow || event.data?.id!==id)return;
       clearTimeout(timer);window.removeEventListener('message',receive);resolve(event.data);
      }
      window.addEventListener('message',receive);
      frame.contentWindow.postMessage({id,priceImage:priceCrop.image,masked:priceCrop.masked,sizeImage:crop(0,.10).image},'*');
     });
     if(result.error)throw Error('辨識服務無法啟動，可重試或直接填價');
     if(!price.value && /^[1-9]\d{2,5}$/.test(result.price) && result.priceConfidence>=65){
      price.value=result.price; candidates++;
     }
     const size=result.size.replace(/\s/g,'');
     if(!series.value && /^(?:F|(?:XS|S|M|L|XL|[2-5]L)(?:-(?:S|M|L|XL|[2-5]L))?)$/.test(size) && result.sizeConfidence>=65){
      series.value=size;
     }
     row.querySelector('small').textContent=price.value?'請對照照片核對價格和尺寸':'價格辨識不確定，請對照照片補上';

    }
    if(current())setStatus('已提出 '+candidates+' 筆候選價格，核對後可一次儲存整批。');
   }catch(e){if(current())setStatus(e.message);}
   finally{frame?.remove();read.disabled=false;if(current())ocr.disabled=!images.length; disableSave(ocr.disabled);}
  };
  async function saveBatch(onlyRow){
   if(!current() || read.disabled)return;
   const prices=[];
   const skipped=[];
   for(const row of onlyRow ? [onlyRow] : rows.children){
    const priceInput=row.querySelector('[name=price]');
    if(!/^[1-9]\d{0,6}$/.test(priceInput.value) || Number(priceInput.value)>1000000){
     skipped.push(row.querySelector('legend').textContent);
     row.querySelector('small').textContent='尚未儲存，請補上正確的價格';
     continue;
    }
    const item={id:Number(row.dataset.id),price:Number(priceInput.value),number:row.querySelector('[name=number]').value.trim(),
     series:row.querySelector('[name=series]').value.trim(),specification:row.querySelector('[name=specification]').value.trim()};
    const previous=images.find(image=>image.id===item.id)?.offer;
    if(item.number===(previous?.number||'') && item.price===previous?.price && item.series===(previous.series||'') && item.specification===(previous.specification||''))continue;
    prices.push(item);
   }
   if(!prices.length){
    setSaveLabel(skipped.length?'還有照片待補價':'這批價格已儲存');
    setStatus(skipped.length?'尚未儲存的照片需要有效價格：'+skipped.join('、'):'這批價格已經儲存，沒有新的變更。');if(onlyRow&&!skipped.length){onlyRow.querySelector('.clearance-editor-fields').hidden=true;onlyRow.querySelector('.edit-clearance').hidden=false;}return;
   }
   setStatus('正在儲存 '+prices.length+' 張照片的價格…');
   const requested=batch;
   read.disabled=ocr.disabled=true; disableSave(true);
   setSaveLabel('正在儲存 '+prices.length+' 張…');
   const controller=new AbortController();
   const timeout=setTimeout(()=>controller.abort(),20000);
   try{
    const result=await api('/admin/clearance/'+requested+'/prices',{method:'PUT',body:JSON.stringify({prices}),signal:controller.signal});
    if(!current() || batch!==requested)return;
    if(result.saved!==prices.length)throw Error('伺服器未確認儲存張數');
    const saved=new Map(prices.map(item=>[item.id,item]));
    for(const image of images){
     if(saved.has(image.id)) image.offer=saved.get(image.id);
    }
    for(const row of rows.children){
     if(saved.has(Number(row.dataset.id)))row.querySelector('small').textContent='價格已儲存';
    }
    if(onlyRow){onlyRow.querySelector('.clearance-editor-fields').hidden=true;onlyRow.querySelector('.edit-clearance').hidden=false;}
    setSaveLabel('已儲存 '+result.saved+' 張');
    setStatus('已儲存 '+result.saved+' 張。已公開的照片可加入購物車。'+(skipped.length?' 下列照片尚未儲存：'+skipped.join('、'):''));
   }catch(e){
    if(current() && batch===requested){
     setSaveLabel('重試儲存');
     setStatus(controller.signal.aborted?'等候太久，尚未收到儲存確認。可直接按「重試儲存」。':'儲存未確認：'+e.message);
    }
   }finally{clearTimeout(timeout);read.disabled=false;if(current()){ocr.disabled=false; disableSave(false);}}
  }
  saveButtons.forEach(button=>button.addEventListener('click',()=>saveBatch()));
 }
 function photoPage(clearance=false){
  const photoLimit=clearance?20:5;
  const photoProducts=products.filter(p=>/^SALE-[0-9a-f-]{36}$/i.test(p.sku)===clearance);
  content.innerHTML=(clearance?intro('特價專區','每批最多 20 張，所有批次會顯示在同一頁。','<button class="primary" id="newSaleBatch">新增一批照片</button>'):intro('照片管理','可多選上傳、查看現有照片、調整順序及刪除。第一張照片會作為封面。',''))+`<section class="panel"><label class="field">${clearance?"選擇批次":"選擇產品"}<select id="photoProduct"><option value="">${clearance?"請新增或選擇批次":"請選擇產品"}</option>${photoProducts.map(p=>`<option value="${p.id}">${clearance ? `批次 ${p.id}（${p.photos} 張）` : `${esc(p.sku)}　${esc(p.name)}`}</option>`).join('')}</select></label><div id="existingPhotos" class="photo-gallery"><p class="muted">選擇產品後載入照片。</p></div><hr><label class="field">選取照片（可多選，JPG／PNG／WebP；HEIC 視裝置支援）<input id="photoFiles" type="file" accept="image/*" multiple></label><div class="modal-actions"><button id="googlePhotos" type="button" disabled>從 Google 相簿選取</button><a id="googlePhotosOpen" target="_blank" rel="noopener noreferrer" hidden>開啟 Google 相簿</a><button id="googlePhotosRead" type="button" hidden>讀取已選照片</button></div><p id="googlePhotosStatus" class="muted" role="status"></p><div id="photoList" class="photo-list">尚未選擇照片</div><div class="progress-track"><div id="photoProgress" class="progress-fill"></div></div><p id="photoStatus" class="muted">${clearance?'每批最多 20 張展示照片。':'每款產品最多 5 張展示照片。'}免費測試版會將照片壓縮成 WebP 或 JPEG 並移除 EXIF；私有保存的是壓縮後的版本，不是手機裡的原始檔，請自行保留原始照片。</p><div class="modal-actions"><label><input id="photoUploadShrink" type="checkbox"> 上傳時縮到寬 480 像素</label><button id="photoUpload" class="primary" disabled>上傳並公開</button></div></section>`;
  content.insertAdjacentHTML('beforeend', `<section class="panel" style="margin-top:15px"><h3>批次縮圖</h3><p>將已存的原圖和展示照縮到寬 480 像素。照片較多時會分批檢查。每批下載備份並套用後，可以接著檢查下一批。</p><div class="modal-actions"><button id="resizePrepare">檢查可縮照片</button><button id="resizeBackup" disabled>下載還原備份</button><button id="resizeApply" class="primary" disabled>套用批次縮圖</button></div><p id="resizeStatus" class="muted" role="status"></p><label class="field">選擇縮圖還原備份<input id="resizeRestoreFile" type="file" accept=".json,application/json"></label><button id="resizeRestore">還原照片</button></section>`);
  setupBatchResize();
  let chosen=[],currentImages=[],publishPending=false,galleryRequestId=0,galleryMutationPending=false,photoBatchPending=false;const uploadTokens=new WeakMap();const select=$('#photoProduct');
  async function refreshImages(){const pid=select.value,requestId=++galleryRequestId;if(!pid){$('#existingPhotos').innerHTML='<p class="muted">選擇產品後載入照片。</p>';return}try{const r=await api(`/admin/products/${pid}/images`);if(select.value!==pid||requestId!==galleryRequestId)return false;currentImages=r.images||[];if(clearance)currentImages.sort((a,b)=>compareClearanceNumbers(a.alt_text?.replace(/^特價照片 /,'').match(/^[0-9]+(?:-[0-9]+)?$/)?.[0],b.alt_text?.replace(/^特價照片 /,'').match(/^[0-9]+(?:-[0-9]+)?$/)?.[0]));const currentProduct=products.find(p=>String(p.id)===pid);if(currentProduct)currentProduct.photos=currentImages.length;$('#existingPhotos').innerHTML=currentImages.length?`<div class="photo-gallery-grid">${currentImages.map((im,i)=>`<article class="photo-thumb"><img src="${esc(im.preview)}" alt="產品照片 ${i+1}" loading="lazy"><b>${clearance?esc(im.alt_text?.replace(/^特價照片 /,'')||'未記錄檔名貨號'):(i===0?'封面照片':`第 ${i+1} 張`)}</b><div class="photo-thumb-actions">${clearance?'':`<button class="soft-btn" data-move="up" data-index="${i}" ${i===0?'disabled':''}>上移</button><button class="soft-btn" data-move="down" data-index="${i}" ${i===currentImages.length-1?'disabled':''}>下移</button>`}<button class="text-btn danger" data-delete-image="${esc(String(im.id))}">刪除</button></div></article>`).join('')}</div>`:'<p class="muted">這款產品目前沒有照片。</p>';
   $('#existingPhotos').querySelectorAll('[data-move]').forEach(b=>b.addEventListener('click',async()=>{if(galleryMutationPending||photoBatchPending)return;galleryMutationPending=true;const i=Number(b.dataset.index),j=b.dataset.move==='up'?i-1:i+1,ids=currentImages.map(x=>x.id);[ids[i],ids[j]]=[ids[j],ids[i]];b.disabled=true;try{await api(`/admin/products/${pid}/images/reorder`,{method:'POST',body:JSON.stringify({ids})});await refreshImages();notify('照片順序已更新')}catch(e){notify('排序失敗：'+e.message)}finally{galleryMutationPending=false}}));
   $('#existingPhotos').querySelectorAll('[data-delete-image]').forEach(b=>b.addEventListener('click',async()=>{if(galleryMutationPending||photoBatchPending)return;if(!confirm('確定刪除這張照片？原圖與展示圖都會刪除，且無法從網站復原。'))return;galleryMutationPending=true;b.disabled=true;try{await api(`/admin/images/${b.dataset.deleteImage}`,{method:'DELETE'});notify('照片已刪除');await refreshImages()}catch(e){b.disabled=false;notify('刪除失敗：'+e.message)}finally{galleryMutationPending=false}}));
   return true;
  }catch(e){if(select.value===pid&&requestId===galleryRequestId)$('#existingPhotos').innerHTML=`<p class="error">照片清單載入失敗：${esc(e.message)}</p>`;if(requestId===galleryRequestId)throw e;return false}}
  select.addEventListener('change',()=>{currentImages=[];publishPending=false;$('#existingPhotos').innerHTML='<p class="muted">正在載入這款商品的照片…</p>';chosen=[];$('#photoFiles').value='';$('#photoList').textContent='尚未選擇照片';$('#photoUpload').textContent='上傳並公開';$('#photoUpload').disabled=true;$('#photoProgress').style.width='0%';$('#photoStatus').textContent='請選擇照片後上傳。';refreshImages().catch(e=>notify('無法載入照片清單：'+e.message))});
  function showChosen(files){chosen=clearance?[...files].sort((a,b)=>compareClearanceNumbers(clearanceFileNumber(a.name),clearanceFileNumber(b.name))):files;if(clearance&&chosen.length>photoLimit){chosen=[];$('#photoFiles').value='';$('#photoStatus').textContent='每批最多 20 張，請重新選取。';}$('#photoList').innerHTML=chosen.length?chosen.map(f=>`<div class="photo-file"><span>▣</span><div><b>${esc(f.name)}</b><small>${(f.size/1024).toFixed(0)} KB</small></div></div>`).join(''):'尚未選擇照片';if(clearance&&chosen.length){
    const previews=document.createElement('div');
    previews.className='photo-gallery-grid';
    for(const file of chosen){
     const img=document.createElement('img');
     img.alt=file.name;img.style.cssText='width:100%;height:90px;object-fit:contain';
     const url=URL.createObjectURL(file);
     img.onload=img.onerror=()=>URL.revokeObjectURL(url);
     img.src=url;
     previews.append(img);
    }
    $('#photoList').prepend(previews);
   }
   $('#photoUpload').disabled=(!chosen.length&&!publishPending)||!select.value;$('#photoUpload').textContent=chosen.length?'上傳並公開':(publishPending?'重試公開':'上傳並公開');}
  $('#photoFiles').addEventListener('change',e=>showChosen([...(e.target.files||[])]));
  setupGooglePhotos(select,photoLimit,()=>currentImages.length+chosen.length,files=>showChosen([...chosen,...files]));
  const shrinkUpload=$('#photoUploadShrink');
  try{shrinkUpload.checked=localStorage.getItem('catalog-upload-width-480')==='true';}catch{}
  shrinkUpload.addEventListener('change',()=>{
   try{localStorage.setItem('catalog-upload-width-480',String(shrinkUpload.checked));}catch{}
  });
  $('#photoUpload').addEventListener('click',async()=>{
   const pid=select.value,btn=$('#photoUpload');if(!pid||(!chosen.length&&!publishPending)||btn.disabled||galleryMutationPending||photoBatchPending||uploadingPhotos)return;photoBatchPending=uploadingPhotos=true;btn.disabled=true;select.disabled=true;$('#photoFiles').disabled=true;try{const fresh=await refreshImages();if(fresh!==true){notify('照片清單已更新，請重新確認後再上傳');btn.disabled=false;select.disabled=false;$('#photoFiles').disabled=false;photoBatchPending=uploadingPhotos=false;return}}catch(e){notify('無法確認目前照片數量，請稍後重試：'+e.message);btn.disabled=false;select.disabled=false;$('#photoFiles').disabled=false;photoBatchPending=uploadingPhotos=false;return}if(select.value!==pid){notify('商品已變更，請重新確認照片');btn.disabled=!chosen.length&&!publishPending;select.disabled=false;$('#photoFiles').disabled=false;photoBatchPending=uploadingPhotos=false;return}if(currentImages.length+chosen.filter(file=>!uploadTokens.has(file)).length>photoLimit){notify(`這款商品已有 ${currentImages.length} 張照片，最多只能再上傳 ${Math.max(0,photoLimit-currentImages.length)} 張`);btn.disabled=false;select.disabled=false;$('#photoFiles').disabled=false;photoBatchPending=uploadingPhotos=false;return}
   let clearancePublished=false;
   try{
   const batch=[...chosen],failed=[],errors=new Map(),shrinkTo480=shrinkUpload.checked;$('#photoProgress').style.width='0%';
   for(let i=0;i<batch.length;i++){
    const f=batch[i];$('#photoStatus').textContent=`正在處理第 ${i+1}／${batch.length} 張：${f.name}`;
    try{
     const standardPhoto=['image/jpeg','image/png','image/webp'].includes(f.type)||(f.type===''&&/\.(jpe?g|png|webp)$/i.test(f.name));
     const applePhoto=/^image\/(heic|heif)(-sequence)?$/i.test(f.type)||((!f.type||f.type==='application/octet-stream')&&/\.(heic|heif)$/i.test(f.name));
     if(!standardPhoto&&!applePhoto)throw Error('請選擇 JPG、PNG、WebP 或裝置可讀取的 HEIC 照片');
     if(f.size===0)throw Error('照片檔案是空的，請重新選擇');if(f.size>15*1024*1024)throw Error('原圖不可超過 15 MiB');
     const decoded=await decodePhoto(f);let display,thumb;try{display=await trialBlob(decoded.image,shrinkTo480?480:1600,.80,shrinkTo480);thumb=await trialBlob(decoded.image,480,.76);}finally{decoded.cleanup();}
     let token=uploadTokens.get(f);if(!token){token=crypto.randomUUID();uploadTokens.set(f,token)}
     const fd=new FormData();fd.append('productId',pid);fd.append('uploadToken',token);if(clearance)fd.append('sourceFilename',f.name);fd.append('original',display,clearance?f.name:`trial-${i}.${display.type==='image/jpeg'?'jpg':'webp'}`);fd.append('display',display);fd.append('thumb',thumb);
     await xhrUpload('/api/admin/photos/upload',fd,p=>{const pct=Math.round(((i+p)/batch.length)*100);$('#photoProgress').style.width=pct+'%';$('#photoStatus').textContent=p>=1?`已傳送第 ${i+1}／${batch.length} 張，正在等候儲存確認…`:`照片上傳中：${i+1}／${batch.length}（${Math.round(p*100)}%）`});
     uploadTokens.delete(f);
    }catch(e){failed.push(f);errors.set(f,e.message);$('#photoStatus').textContent=`${f.name} 上傳失敗：${e.message}；將保留這張供重試。`}
   }
   chosen=failed;$('#photoFiles').value='';$('#photoList').innerHTML=chosen.length?chosen.map(f=>`<div class="photo-file"><span>⚠</span><div><b>${esc(f.name)}</b><small>${esc(errors.get(f))}</small></div></div>`).join(''):'尚未選擇照片';
   if(failed.length){$('#photoStatus').textContent=`${batch.length-failed.length} 張成功，${failed.length} 張失敗；按「重新上傳失敗照片」即可只重試失敗項目。`;notify('部分照片未完成，失敗照片已保留')}
   else{
    publishPending=true;
    $('#photoStatus').textContent='照片已上傳，正在公開商品…';
    if(clearance)btn.textContent='正在公開照片…';
    try{
     await updatePublication(pid);
     publishPending=false;
     clearancePublished=clearance;
     const product=products.find(p=>String(p.id)===pid);
     if(product){
      product.status='active';
      if(!publishedSkus.includes(product.sku)){publishedSkus.push(product.sku);publishedCount++}
      if(pendingSkus.includes(product.sku)){pendingSkus=pendingSkus.filter(sku=>sku!==product.sku);pendingCount--}
     }
     $('#photoStatus').textContent=clearance?'本批照片已公開，可到「批次核對特價」確認價格。':'照片已上傳，商品已公開。';
     notify('商品已公開');
    }catch(e){$('#photoStatus').textContent='照片已儲存，公開未完成：'+e.message+'。請按「重試公開」。'}
   }
   try{
    const refreshed=await refreshImages();
    if(refreshed!==true)throw Error('照片清單未能確認更新');
    if(clearance){
     select.selectedOptions[0].textContent=`批次 ${pid}（${currentImages.length} 張）`;
     if(clearancePublished)$('#photoStatus').textContent=`本批 ${currentImages.length} 張照片已公開，可到「批次核對特價」確認價格。`;
    }
   }catch(e){notify('照片清單更新失敗，請重新選擇商品確認照片：'+e.message)}
   }catch(e){notify('批次上傳處理中斷：'+e.message+'；請重新確認照片清單後重試');$('#photoStatus').textContent='批次處理中斷，請檢查照片清單後重試';}
   finally{select.disabled=false;$('#photoFiles').disabled=false;btn.textContent=chosen.length?'重新上傳失敗照片':(publishPending?'重試公開':clearancePublished?'本批照片已公開':'上傳並公開');btn.disabled=!chosen.length&&!publishPending;photoBatchPending=uploadingPhotos=false;}
  });
  if(clearance){
   clearancePricing(select);
   content.insertAdjacentHTML('beforeend','<section class="panel"><h3>特價批次管理</h3>'+productTable(photoProducts,true)+'</section>');
   bindEdit();
   const create=$('#newSaleBatch');
   let token;
   create.addEventListener('click',async()=>{
    if(uploadingPhotos||create.disabled)return;
    create.disabled=true;
    token ||= crypto.randomUUID();
    try{
     const batch=await api('/admin/clearance/batches',{method:'POST',body:JSON.stringify({token})});
     if(page==='clearance'){
      selectedPhotoProduct=String(batch.id);
      await load();
     }
    }catch(e){notify('無法新增批次：'+e.message);create.disabled=false;}
   });
  }
  select.value=selectedPhotoProduct;
  selectedPhotoProduct='';
  if(select.value)refreshImages().catch(e=>notify('無法載入照片清單：'+e.message));
 }
 async function decodePhoto(file){
  if(typeof createImageBitmap==='function'){try{const bitmap=await createImageBitmap(file);return {image:bitmap,cleanup:()=>bitmap.close?.()}}catch{}}
  const url=URL.createObjectURL(file);
  try{const img=new Image();img.decoding='async';await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('無法讀取這張照片，請改用 JPG 或 PNG 格式'));img.src=url});return {image:img,cleanup:()=>URL.revokeObjectURL(url)}}
  catch(error){URL.revokeObjectURL(url);throw error}
 }
 async function trialBlob(bitmap,side,quality,widthOnly=false){while(side>=120){const blob=await canvasBlob(bitmap,side,quality,widthOnly);if(blob.size<=524288)return blob;side=Math.floor(side*.75);quality=Math.max(.45,quality-.08);}throw Error('照片無法壓縮至免費版大小限制');}
 async function canvasBlob(bitmap,maxSide,quality,widthOnly=false){
  const scale=widthOnly?Math.min(1,maxSide/bitmap.width,1600/bitmap.height):Math.min(1,maxSide/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));
  canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  canvas.getContext('2d',{alpha:false}).drawImage(bitmap,0,0,canvas.width,canvas.height);
  const encode=type=>new Promise(resolve=>canvas.toBlob(resolve,type,quality));
  const webp=await encode('image/webp');
  if(webp?.type==='image/webp')return webp;
  const jpeg=await encode('image/jpeg');
  if(jpeg?.type==='image/jpeg')return jpeg;
  throw Error('無法將照片轉換成 WebP 或 JPEG，請重新選取照片');
 }
 function xhrUpload(url,formData,onProgress){return new Promise((resolve,reject)=>{const x=new XMLHttpRequest();x.open('POST',url);x.withCredentials=true;x.timeout=120000;x.ontimeout=()=>reject(Error('上傳逾時，請檢查網路後重試；若照片已成功上傳，系統會避免重複新增'));x.onabort=()=>reject(Error('照片上傳已中止'));x.upload.onprogress=e=>{if(e.lengthComputable)onProgress(e.loaded/e.total)};x.onload=()=>{let d={};try{d=JSON.parse(x.responseText)}catch{}if(x.status>=200&&x.status<300){if(d?.ok===true&&d.uploaded===1)resolve(d);else reject(Error('伺服器未確認照片已儲存，請重試上傳'))}else reject(Error(d.error||`伺服器錯誤 (${x.status})`))};x.onerror=()=>reject(Error('網路中斷'));x.send(formData)})}
 function csvPage(){content.innerHTML=intro('CSV 匯入／匯出','支援 UTF-8（含 BOM）。匯入前先乾跑檢查，既有 SKU 不會被覆寫。','<button class="outline-btn" id="csvExport">↓ 匯出全部產品 CSV</button>')+`<section class="panel"><h3>匯入產品資料</h3><p>選擇 CSV 檔案。必要欄位：<b>sku、name、category</b>；可選欄位：series、keywords、specification、internal_note。匯入資料一律先建立為草稿。</p><label class="field">選擇 CSV 檔案<input id="csvFile" type="file" accept=".csv,text/csv"></label><div id="csvFileName" class="muted">尚未選擇檔案</div><div class="modal-actions"><button id="csvPreview" class="primary" disabled>先檢查檔案</button></div><div id="csvResult"></div></section>`;
  let csvText='';const fileInput=$('#csvFile');fileInput.addEventListener('change',async()=>{const f=fileInput.files?.[0];csvText='';$('#csvResult').innerHTML='';$('#csvFileName').textContent=f?`${f.name}（${(f.size/1024).toFixed(1)} KB）`:'尚未選擇檔案';$('#csvPreview').disabled=!f;if(f){try{csvText=await f.text()}catch(e){notify('無法讀取檔案')}}});
  $('#csvPreview').addEventListener('click',async()=>{try{const r=await api('/admin/import/preview',{method:'POST',body:JSON.stringify({csv:csvText})});$('#csvResult').innerHTML=`<div class="notice" style="margin-top:18px">乾跑結果：共 ${r.total} 列，可新增 ${r.valid} 列。${r.canImport?'檢查通過；按下匯入後才會寫入資料庫。':'發現問題，請修正 CSV 後重新檢查。'}</div>${r.issues.length?`<ul class="issue-list">${r.issues.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}${r.canImport?'<div class="modal-actions"><button id="csvDoImport" class="primary">確認匯入為草稿</button></div>':''}`;$('#csvDoImport')?.addEventListener('click',async()=>{if(!confirm('確定匯入這些產品？所有資料會先建立為草稿，不會自動公開。'))return;try{const done=await api('/admin/import',{method:'POST',body:JSON.stringify({csv:csvText})});notify(`已匯入 ${done.imported} 筆草稿`);await load()}catch(e){notify('匯入失敗：'+e.message)}})}catch(e){$('#csvResult').innerHTML=`<div class="notice">檢查失敗：${esc(e.message)}</div>`}});
  $('#csvExport').addEventListener('click',async()=>{try{const r=await fetch('/api/admin/export.csv',{credentials:'same-origin'});if(!r.ok)throw Error(`匯出失敗 (${r.status})`);const blob=await r.blob(),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='catalog-products.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);notify('CSV 已準備下載')}catch(e){notify(e.message)}})
 }

 function setupBatchResize(){
  const prepare=$('#resizePrepare'),save=$('#resizeBackup'),apply=$('#resizeApply'),restore=$('#resizeRestore'),status=$('#resizeStatus');
  const workingButtons=[prepare,save,apply,restore];
  const asBlob=row=>new Blob([Uint8Array.from(atob(row.data),char=>char.charCodeAt(0))],{type:row.type});
  const digest=async blob=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),byte=>byte.toString(16).padStart(2,'0')).join('');
  const toPublicKey=key=>key.startsWith('private/originals/')||key.startsWith('public/display/');
  const backupLimit=24*1024*1024;
  let changes=[],backupDownloaded=false,scanCursor='',nextScanCursor='',completed=0;
  async function run(work){
   const previous=workingButtons.map(button=>button.disabled);
   workingButtons.forEach(button=>button.disabled=true);
   try{await work()}catch(error){status.textContent=error.message}
   finally{workingButtons.forEach((button,i)=>button.disabled=previous[i]);save.disabled=!changes.length;apply.disabled=!changes.length||!backupDownloaded}
  }
  async function send(row,expected,blob,mode){
   const form=new FormData();
   form.set('key',row.key);
   form.set('expected',expected);
   form.set('photo',blob);
   form.set('mode',mode);
   await api('/admin/photos/resize',{method:'PUT',body:form});
  }
  prepare.onclick=()=>run(async()=>{
   changes=[];backupDownloaded=false;completed=0;
   const prepared=[];
   let cursor=scanCursor,checked=0,bytes=0;
   nextScanCursor='';
   scan: do{
    const batch=await api('/admin/backup/images?cursor='+encodeURIComponent(cursor));
    if(batch.format!=='catalog-v12-d1-photo-batch'||!Array.isArray(batch.images))throw Error('無法讀取照片備份');
    let lastScanned=cursor;
    for(const row of batch.images){
     if(toPublicKey(row.key)&&prepared.length&&bytes+row.size>backupLimit){
      nextScanCursor=lastScanned;
      break scan;
     }
     lastScanned=row.key;
     if(!toPublicKey(row.key))continue;
     const original=asBlob(row);
     if(original.size!==row.size||await digest(original)!==row.sha256)throw Error('照片備份驗證失敗');
     status.textContent='正在檢查照片，已完成 '+(++checked)+' 個檔案…';
     const {image,cleanup}=await decodePhoto(original);
     try{
      if(image.width<=480)continue;
      const canvas=document.createElement('canvas');
      canvas.width=480;
      canvas.height=Math.max(1,Math.round(image.height*480/image.width));
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
      const smaller=await new Promise(resolve=>canvas.toBlob(resolve,row.type,.82));
      if(!smaller||smaller.type!==row.type||smaller.size>=original.size)continue;
      bytes+=original.size;
      prepared.push({row,smaller,newHash:await digest(smaller)});
     }finally{cleanup()}
    }
    if(batch.hasMore&&(!batch.nextCursor||batch.nextCursor<=cursor))throw Error('照片備份批次不完整');
    cursor=batch.hasMore?batch.nextCursor:'';
   }while(cursor);
   changes=prepared;
   const savings=changes.reduce((sum,item)=>sum+item.row.size-item.smaller.size,0);
   status.textContent='這批可縮小 '+changes.length+' 個檔案，預計省 '+(savings/1048576).toFixed(2)+' MiB。'+(changes.length?'請先下載還原備份。':'')+(nextScanCursor?' 套用後可接著檢查下一批。':'');
  });
  save.onclick=()=>{
   const backup={format:'catalog-resize-rollback',version:1,photos:changes.map(({row,newHash})=>({row,newHash}))};
   const link=document.createElement('a');
   link.href=URL.createObjectURL(new Blob([JSON.stringify(backup)],{type:'application/json'}));
   link.download='型錄照片縮圖還原備份_'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';
   document.body.append(link);link.click();link.remove();
   setTimeout(()=>URL.revokeObjectURL(link.href),60000);
   backupDownloaded=true;apply.disabled=false;
   status.textContent='已要求下載備份。確認 iPad「檔案」裡看得到備份後，再按套用。';
  };
  apply.onclick=()=>{
   if(!backupDownloaded||(!completed&&!window.confirm('已確認備份存到「檔案」？確定後會替換型錄照片。')))return;
   run(async()=>{
    while(completed<changes.length){
     const {row,smaller}=changes[completed];
     status.textContent='正在套用 '+(completed+1)+'／'+changes.length+' 個檔案…';
     for(let attempt=0;;attempt++){
      try{await send(row,row.sha256,smaller,'resize');break;}
      catch(error){
       const temporary=error instanceof TypeError||/\((?:502|503|504)\)$/.test(error.message);
       if(!temporary||attempt>=2)throw Error('已完成 '+completed+'／'+changes.length+' 個檔案。'+error.message+'。保留此分頁，再按「套用批次縮圖」即可從中斷處繼續。');
       status.textContent='已完成 '+completed+'／'+changes.length+' 個檔案，連線暫時中斷，正在重試…';
       await new Promise(resolve=>setTimeout(resolve,1500*(attempt+1)));
      }
     }
     completed++;
    }
    const total=completed;
    changes=[];backupDownloaded=false;completed=0;
    scanCursor=nextScanCursor;
    nextScanCursor='';
    prepare.textContent=scanCursor?'檢查下一批':'檢查可縮照片';
    status.textContent='這批已完成縮圖，共替換 '+total+' 個檔案。'+(scanCursor?'還有照片待檢查，可按「檢查下一批」。':'');
   });
  };
  restore.onclick=()=>run(async()=>{
   const file=$('#resizeRestoreFile').files[0];
   if(!file||file.size>36*1024*1024)throw Error('請選取有效的縮圖還原備份檔');
   const backup=JSON.parse(await file.text());
   if(backup.format!=='catalog-resize-rollback'||backup.version!==1||!Array.isArray(backup.photos))throw Error('縮圖備份格式不符');
   const seen=new Set();
   const originals=[];
   for(const {row,newHash} of backup.photos){
    const original=asBlob(row);
    if(!toPublicKey(row.key)||seen.has(row.key)||!(/^[a-f0-9]{64}$/).test(newHash)||original.size!==row.size||await digest(original)!==row.sha256)throw Error('縮圖備份完整性驗證失敗');
    seen.add(row.key);originals.push({row,newHash,original});
   }
   if(!window.confirm('確定要用備份還原這批照片？'))return;
   let completed=0;
   for(const {row,newHash,original} of originals){
    try{await send(row,newHash,original,'restore')}
    catch(error){throw Error('已核對或還原 '+completed+' 個檔案。'+error.message)}
    completed++;
   }
   changes=[];backupDownloaded=false;
   scanCursor=nextScanCursor='';
   prepare.textContent='檢查可縮照片';
   status.textContent='已核對或還原 '+completed+' 個檔案。';
  });
 }
 function backupPage(){content.innerHTML=intro('備份與還原','測試版備份包含產品、分類、已儲存的壓縮照片、設定及版本資訊；不包含上傳前的相機原始檔。','')+`<div class="notice">目前備份照片總量上限為 18 MiB，超過時整份備份會失敗，無法用此功能備份每季約 800 張照片。還原功能也尚未完成；在完成大量照片備份與還原前，請保留 iPad／手機上的原始照片，不要把本網站當成唯一備份。</div><section class="panel"><h3>下載測試版備份</h3><p>備份檔會包含產品資料及網站已儲存的壓縮照片。請下載後保存到 iPad「檔案」或其他安全位置。備份不包含管理密碼與工作階段憑證。</p><div class="modal-actions"><button id="backupDownload" class="primary">產生並下載備份</button><span id="backupStatus" class="muted">尚未產生備份</span></div></section><section class="panel" style="margin-top:15px"><h3>另外保存商品資料（不含照片）</h3><p>當照片超過 18 MiB，仍可單獨下載商品、分類與網站設定。這不是完整備份，也無法直接還原照片。</p><a class="outline-btn" href="/api/admin/backup/tables" download="catalog-tables-only.json">下載商品資料 JSON</a><p>已下載商品資料檔案核對：</p><input id="tablesVerifyFile" type="file" accept=".json,application/json"><p id="tablesVerifyStatus" class="muted">尚未選擇檔案</p></section><section class="panel" style="margin-top:15px"><h3>完整備份準備檢查</h3><p>檢查資料表、照片數量、容量、R2 狀態與分批備份所需次數。這是唯讀檢查，不會刪除資料。</p><button id="backupPreflight" class="outline-btn">檢查備份準備狀態</button><p id="backupPreflightStatus" class="muted">尚未檢查</p></section><section class="panel" style="margin-top:15px"><h3>疑似未使用照片</h3><p>找出 D1 中沒有被商品照片或已發布頁面引用的檔案。只產生報告，不會刪除。</p><button id="orphanPhotoReport" class="outline-btn">下載疑似未使用照片清單</button><p id="orphanPhotoStatus" class="muted">尚未檢查</p></section><section class="panel" style="margin-top:15px"><h3>商品資料健康檢查</h3><p>一次核對商品、照片欄位、缺少照片的上架商品，以及已發布的檔案數量；不會更動資料。</p><button id="catalogAudit" class="outline-btn">檢查全部商品資料</button> <button id="catalogIssueExport" class="outline-btn">下載全部問題商品清單</button><p id="catalogAuditStatus" class="muted">尚未檢查</p></section><section class="panel" style="margin-top:15px"><h3>核對網站照片是否遺失</h3><p>逐批檢查每件商品的照片檔案是否存在，不會修改或刪除資料。</p><button id="photoIntegrityAudit" class="outline-btn">開始檢查全部商品照片</button><p id="photoIntegrityStatus" class="muted">尚未檢查</p></section><section class="panel" style="margin-top:15px"><h3>逐批下載 D1 照片</h3><p>每批最多 10 個壓縮照片檔案。每按一次下載一份 JSON，請在 iPad「檔案」中確認已保存，再按下一批。只包含 D1 照片，不含 R2；目前不能直接還原。大量照片需要下載很多批次。</p><button id="backupPhotoBatch" class="outline-btn">下載第一批 D1 照片</button> <button id="backupPhotoReset" class="outline-btn">重新從第一批開始</button><p>驗證已下載的照片批次：<input id="backupBatchVerifyFile" type="file" accept=".json,application/json"></p><p id="backupBatchVerifyStatus" class="muted">尚未選擇批次檔案</p><section><h4>離線核對整組照片備份</h4><p>同時選擇「商品資料 JSON」和全部「D1 照片批次 JSON」。逐一核對照片校驗碼、重複檔案、商品參照及缺少檔案。僅讀取 iPad 選取的檔案，不會上傳或更動網站。</p><p>建議同時選取「備份清單 JSON」，用來核對照片檔案總數；如果未選清單，僅能檢查已選取的檔案。</p><button id="backupManifestDownload" class="outline-btn">下載備份清單 JSON</button><input id="backupSetFiles" type="file" accept=".json,application/json" multiple><button id="backupSetVerify" class="outline-btn">核對整組備份</button><p id="backupSetStatus" class="muted">尚未核對</p></section><p id="backupPhotoBatchStatus" class="muted">尚未下載</p></section><section class="panel" style="margin-top:15px"><h3>檢查備份檔</h3><p>選擇之前下載的 JSON 備份檔，系統會檢查版本、資料表及照片項目。這個階段只提供完整性檢查，尚未開放覆蓋還原。</p><label class="field">選擇備份檔<input id="backupFile" type="file" accept=".json,application/json"></label><div id="backupInspectResult" class="muted">尚未選擇備份檔</div><button id="backupInspect" class="outline-btn" disabled>檢查備份內容</button></section><div class="notice" style="margin-top:15px">安全提醒：正式覆蓋還原會取代目前資料。必須先完成還原前自動備份、原子回復及實際測試；這些驗證尚未完成，因此目前不會提供可能造成資料遺失的還原按鈕。</div>`;
  $('#backupDownload').addEventListener('click',async()=>{const b=$('#backupDownload'),status=$('#backupStatus');b.disabled=true;b.textContent='正在整理資料與照片…';status.textContent='請保持此頁開啟直到下載開始';try{const r=await fetch('/api/admin/backup/export',{credentials:'same-origin'});if(!r.ok){let e={};try{e=await r.json()}catch{}throw Error(e.error||`備份失敗 (${r.status})`)}const blob=await r.blob(),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`產品型錄完整備份_${new Date().toISOString().slice(0,10)}.json`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);status.textContent=`備份檔已準備下載（${(blob.size/1024/1024).toFixed(2)} MB）`;notify('備份檔已準備下載')}catch(e){status.textContent='備份未完成：'+e.message;notify('備份失敗：'+e.message)}finally{b.disabled=false;b.textContent='重新產生並下載備份'}});
  const tablesVerify=$('#tablesVerifyFile');if(tablesVerify)tablesVerify.addEventListener('change',async()=>{const status=$('#tablesVerifyStatus'),file=tablesVerify.files?.[0];if(!file)return;status.textContent='正在檢查商品資料備份…';try{if(file.size>32*1024*1024)throw Error('商品資料備份檔超過 32 MiB 檢查上限');const b=JSON.parse(await file.text()),names=['categories','products','product_images','publish_revisions','published_catalog','published_media','audit_log','app_settings','photo_upload_requests'];if(b.format!=='catalog-v12-tables-only'||b.version!==1||!b.tables||names.some(n=>!Array.isArray(b.tables[n])))throw Error('檔案格式或資料表不完整');const products=b.tables.products.length,photos=b.tables.product_images.length;const ids=new Set(b.tables.products.map(p=>p.id));const missing=b.tables.product_images.filter(p=>!ids.has(p.product_id)).length;status.textContent='格式檢查完成：商品 '+products+' 件、照片紀錄 '+photos+' 筆、找不到商品的照片紀錄 '+missing+' 筆。這份檔案不含照片內容，不能直接還原。'}catch(e){status.textContent='檢查失敗：'+e.message}});
  const preflight=$('#backupPreflight');if(preflight)preflight.addEventListener('click',async()=>{preflight.disabled=true;const status=$('#backupPreflightStatus');status.textContent='正在核對備份準備狀態…';try{const r=await api('/admin/backup/preflight');status.textContent='商品 '+r.tables.products+' 件、照片檔案 '+r.d1Images+' 個、D1 照片 '+(r.d1Bytes/1048576).toFixed(1)+' MiB、預估 '+r.photoBatchPages+' 批；'+(r.singleBackupPossible?'單檔備份容量符合條件。':'目前不適用單檔完整備份。')+' '+(r.warnings.length?r.warnings.join('；'):'未發現此項檢查涵蓋的異常。')+' 尚無自動完整還原。'}catch(e){status.textContent='檢查失敗：'+e.message}finally{preflight.disabled=false}});
  const orphanButton=$('#orphanPhotoReport');if(orphanButton)orphanButton.addEventListener('click',async()=>{orphanButton.disabled=true;const status=$('#orphanPhotoStatus');let cursor='',files=[];try{for(let page=0;page<1000;page++){const r=await api('/admin/photos/orphans?cursor='+encodeURIComponent(cursor));if(!Array.isArray(r.files))throw Error('報告格式不正確');files.push(...r.files);status.textContent='已找到 '+files.length+' 個疑似未使用檔案';if(!r.hasMore){const blob=new Blob([JSON.stringify({format:'catalog-v12-orphan-report',createdAt:new Date().toISOString(),files,readOnly:true},null,2)],{type:'application/json'}),link=document.createElement('a'),objectUrl=URL.createObjectURL(blob);link.href=objectUrl;link.download='疑似未使用照片_'+new Date().toISOString().slice(0,10)+'.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);status.textContent='完成：'+files.length+' 個疑似未使用檔案，已準備下載報告；沒有刪除照片。';return}if(!r.nextCursor||r.nextCursor===cursor)throw Error('檢查進度未前進');cursor=r.nextCursor}throw Error('超過檢查批次上限')}catch(e){status.textContent='檢查未完成：'+e.message}finally{orphanButton.disabled=false}});
  const catalogAuditButton=$('#catalogAudit');if(catalogAuditButton)catalogAuditButton.addEventListener('click',async()=>{catalogAuditButton.disabled=true;const status=$('#catalogAuditStatus');status.textContent='正在檢查商品資料…';try{const r=await api('/admin/catalog/audit'),c=r.counts;status.textContent='商品 '+c.products+' 件、上架 '+c.activeProducts+' 件、照片 '+c.photos+' 筆、缺少照片的上架商品 '+c.productsWithoutPhotos+' 件、缺展示圖 '+c.photosWithoutDisplay+' 筆、缺縮圖 '+c.photosWithoutThumb+' 筆、重複 SKU '+c.duplicateSkus+' 組。'+(r.readyForPublish?'資料欄位初步通過，仍需檢查實際照片檔案。':'有資料需要修正，請先處理再發布。')}catch(e){status.textContent='檢查失敗：'+e.message}finally{catalogAuditButton.disabled=false}});
  const issueButton=$('#catalogIssueExport');if(issueButton)issueButton.addEventListener('click',async()=>{issueButton.disabled=true;const status=$('#catalogAuditStatus');let after=0,scanned=0,issues=[];try{for(let page=0;page<1000;page++){const r=await api('/admin/catalog/issues?after='+after);if(!Array.isArray(r.issues)||!Number.isSafeInteger(r.scanned))throw Error('檢查回應格式不正確');scanned+=r.scanned;issues.push(...r.issues);status.textContent='已檢查 '+scanned+' 件商品，找到 '+issues.length+' 項問題';if(!r.hasMore){const header=['商品編號','商品名稱','問題','異常照片數'],csvCell=v=>{const raw=String(v??'');const safe=/^[\s\u0000-\u001f]*[=+@\-]/.test(raw)?"'"+raw:raw;return '"'+safe.replaceAll('"','""')+'"'},lines=[header.join(','),...issues.map(x=>[x.sku,x.name,x.problem,x.count??''].map(csvCell).join(','))],blob=new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}),link=document.createElement('a'),objectUrl=URL.createObjectURL(blob);link.href=objectUrl;link.download='商品問題清單_'+new Date().toISOString().slice(0,10)+'.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);status.textContent='檢查完成：'+scanned+' 件商品、'+issues.length+' 項問題；已準備下載報告。';return}if(!Number.isSafeInteger(r.nextAfter)||r.nextAfter<=after)throw Error('檢查進度未前進');after=r.nextAfter}throw Error('商品數量超過檢查上限')}catch(e){status.textContent='商品問題清單未完成：'+e.message}finally{issueButton.disabled=false}});
  const auditButton=$('#photoIntegrityAudit');if(auditButton)auditButton.addEventListener('click',async()=>{auditButton.disabled=true;let after=0,photos=0,files=0,missing=[];const status=$('#photoIntegrityStatus');try{for(let page=0;page<1000;page++){const result=await api('/admin/photos/audit?after='+after);photos+=result.photosChecked;files+=result.filesChecked;missing.push(...result.missing);status.textContent='已核對 '+photos+' 張商品照片、'+files+' 個檔案；目前發現 '+missing.length+' 個缺失';if(!result.hasMore){status.textContent+='。'+(missing.length?'請保留原始照片並處理缺失，前幾項：'+missing.slice(0,5).map(x=>x.key).join('、'):'檢查完成，沒有發現遺失檔案。');const report={format:'catalog-photo-integrity-report',checkedAt:new Date().toISOString(),photosChecked:photos,filesChecked:files,missing};const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),link=document.createElement('a'),fileUrl=URL.createObjectURL(blob);link.href=fileUrl;link.download='照片完整性檢查報告_'+new Date().toISOString().slice(0,10)+'.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(fileUrl),30000);status.textContent+=' 已準備檢查報告下載，請確認 iPad 已儲存。';return}if(result.nextAfter<=after)throw Error('檢查進度未前進');after=result.nextAfter}throw Error('檢查超過批次上限，尚未完成')}catch(e){status.textContent='檢查中斷：'+e.message}finally{auditButton.disabled=false}});
  const exportBatchButton=document.querySelector('#backupPhotoBatch');if(exportBatchButton){let nextCursor='',batchNumber=0,finished=false,exportedFiles=0,initialImageCount=null;try{const saved=JSON.parse(sessionStorage.getItem('catalogD1BackupProgress')||'null');if(saved&&typeof saved.cursor==='string'&&saved.cursor.length<=512&&Number.isSafeInteger(saved.batch)&&saved.batch>=0){nextCursor=saved.cursor;batchNumber=saved.batch;finished=!!saved.finished;exportedFiles=Number.isSafeInteger(saved.exportedFiles)?saved.exportedFiles:0;initialImageCount=Number.isSafeInteger(saved.initialImageCount)?saved.initialImageCount:null;if(batchNumber){$('#backupPhotoBatchStatus').textContent='本次瀏覽工作階段已準備 '+batchNumber+' 批下載；請確認檔案已保存。';exportBatchButton.textContent=finished?'D1 照片批次匯出結束':'繼續下載下一批 D1 照片';exportBatchButton.disabled=finished}}}catch{}exportBatchButton.addEventListener('click',async()=>{if(finished)return;exportBatchButton.disabled=true;const status=$('#backupPhotoBatchStatus');try{if(batchNumber===0&&initialImageCount===null){const manifest=await api('/admin/backup/manifest');initialImageCount=manifest.legacyImages}const response=await fetch('/api/admin/backup/images?cursor='+encodeURIComponent(nextCursor),{credentials:'same-origin'});if(!response.ok){let err={};try{err=await response.json()}catch{}throw Error(err.error||'照片分批匯出失敗')}const result=await response.json();if(result.format!=='catalog-v12-d1-photo-batch'||!Array.isArray(result.images))throw Error('照片備份格式錯誤');if(result.hasMore&&(!result.nextCursor||result.nextCursor===nextCursor))throw Error('照片備份游標未前進');for(const photo of result.images){if(!photo.sha256||!Number.isSafeInteger(photo.size)||!photo.data)throw Error('照片備份缺少校驗資料：'+photo.key);const raw=atob(photo.data),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));if(bytes.length!==photo.size)throw Error('照片備份大小不符：'+photo.key);const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');if(hash!==photo.sha256)throw Error('照片備份內容校驗失敗：'+photo.key)}batchNumber++;const blob=new Blob([JSON.stringify(result)],{type:'application/json'}),link=document.createElement('a'),objectUrl=URL.createObjectURL(blob);link.href=objectUrl;link.download='D1照片備份_第'+String(batchNumber).padStart(4,'0')+'批.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);nextCursor=result.nextCursor||'';finished=!result.hasMore;exportedFiles+=result.images.length;try{sessionStorage.setItem('catalogD1BackupProgress',JSON.stringify({cursor:nextCursor,batch:batchNumber,finished,exportedFiles,initialImageCount}))}catch{}let completionWarning='';if(finished){try{const manifest=await api('/admin/backup/manifest');if(manifest.legacyImages!==exportedFiles||initialImageCount!==exportedFiles)completionWarning=' 警告：開始時 '+initialImageCount+' 個、已匯出 '+exportedFiles+' 個、結束時 '+manifest.legacyImages+' 個；備份期間資料可能變動，請重新核對。';}catch(e){completionWarning=' 注意：無法核對照片總數：'+e.message}}status.textContent='第 '+batchNumber+' 批已準備下載，包含 '+result.images.length+' 個檔案。'+(finished?'全部 D1 批次已列出，請確認每個檔案都已儲存。':'請按下一批並逐一儲存。')+completionWarning;exportBatchButton.textContent=finished?'D1 照片批次匯出結束':'下載下一批 D1 照片';}catch(e){status.textContent='未完成：'+e.message}finally{exportBatchButton.disabled=finished}})}
  const backupManifestDownload=$('#backupManifestDownload');if(backupManifestDownload)backupManifestDownload.addEventListener('click',async()=>{backupManifestDownload.disabled=true;try{const manifest=await api('/admin/backup/manifest');if(manifest.format!=='catalog-v12-backup-manifest')throw Error('清單格式不正確');const blob=new Blob([JSON.stringify(manifest,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='備份清單_'+new Date().toISOString().slice(0,10)+'.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);notify('備份清單已準備下載')}catch(e){notify('備份清單下載失敗：'+e.message)}finally{backupManifestDownload.disabled=false}});
  const backupSetButton=$('#backupSetVerify');if(backupSetButton)backupSetButton.addEventListener('click',async()=>{const files=[...($('#backupSetFiles').files||[])],status=$('#backupSetStatus');if(!files.length){status.textContent='請先選取商品資料 JSON 和所有照片批次 JSON';return}backupSetButton.disabled=true;let tables=null,manifest=null,keys=new Set(),duplicates=[],batches=0,totalBytes=0,unfinishedBatches=0,emptyBatches=0,segments=[];try{if(files.length>1000)throw Error('一次最多核對 1000 個檔案');for(let i=0;i<files.length;i++){const file=files[i];status.textContent='正在核對第 '+(i+1)+' / '+files.length+' 個檔案';if(file.size>12*1024*1024)throw Error(file.name+' 超過 12 MiB 單檔檢查上限');const obj=JSON.parse(await file.text());if(obj.format==='catalog-v12-backup-manifest'){if(manifest)throw Error('選取了多份備份清單');if(obj.version!==1||!Number.isSafeInteger(obj.legacyImages)||obj.legacyImages<0||!Number.isSafeInteger(obj.legacyBytes)||obj.legacyBytes<0||!obj.tables||obj.storageMode!=='d1-trial')throw Error('備份清單格式錯誤或包含尚未支援的 R2 資料');manifest=obj}else if(obj.format==='catalog-v12-tables-only'){if(tables)throw Error('選取了多份商品資料檔案');tables=obj.tables;if(!tables||!['categories','products','product_images','publish_revisions','published_catalog','published_media','audit_log','app_settings','photo_upload_requests'].every(k=>Array.isArray(tables[k])))throw Error('商品資料表不完整')}else if(obj.format==='catalog-v12-d1-photo-batch'){if(!Array.isArray(obj.images)||obj.images.length>10)throw Error(file.name+' 的照片批次格式不正確');batches++;segments.push({start:obj.startCursor,end:obj.nextCursor,hasMore:obj.hasMore,first:obj.images[0]?.key,last:obj.images.at(-1)?.key});if(obj.hasMore===true)unfinishedBatches++;if(obj.images.length===0)emptyBatches++;if(obj.exportedCount!==obj.images.length)throw Error(file.name+' 匯出數量與內容不符');if(typeof obj.startCursor!=='string'||typeof obj.nextCursor!=='string'||typeof obj.hasMore!=='boolean')throw Error(file.name+' 缺少備份連續性資訊，請重新下載批次');if(obj.images.some((im,j)=>j>0&&im.key<=obj.images[j-1].key))throw Error(file.name+' 照片排序錯誤');if(obj.images.length&&obj.nextCursor!==obj.images.at(-1).key)throw Error(file.name+' 下一批游標與照片不符');if(obj.hasMore&&obj.images.length!==10)throw Error(file.name+' 非最後批次照片數量不正確');for(const im of obj.images){if(typeof im.key!=='string'||!/^((private\/originals\/\d+\/)|(public\/(display|thumb)\/\d+\/))[A-Za-z0-9._-]+$/.test(im.key)||!['image/jpeg','image/png','image/webp'].includes(im.type)||typeof im.data!=='string'||typeof im.sha256!=='string'||!Number.isSafeInteger(im.size)||im.size<1||im.size>524288)throw Error(file.name+' 含不正確的照片紀錄');if(keys.has(im.key))duplicates.push(im.key);keys.add(im.key);const bytes=Uint8Array.from(atob(im.data),c=>c.charCodeAt(0));if(bytes.length!==im.size)throw Error('照片大小不符：'+im.key);if(im.type==='image/jpeg'&&!(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)||im.type==='image/png'&&!(bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71)||im.type==='image/webp'&&!(bytes[0]===82&&bytes[1]===73&&bytes[2]===70&&bytes[3]===70&&bytes[8]===87&&bytes[9]===69&&bytes[10]===66&&bytes[11]===80))throw Error('照片內容與宣告格式不一致：'+im.key);if(im.key.startsWith('public/')&&!['image/webp','image/jpeg'].includes(im.type))throw Error('公開展示圖必須為 WebP 或 JPEG：'+im.key);const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(n=>n.toString(16).padStart(2,'0')).join('');if(digest!==im.sha256)throw Error('照片校驗碼不符：'+im.key);totalBytes+=bytes.length}}else throw Error(file.name+' 不是支援的備份檔案')}if(!tables)throw Error('缺少商品資料 JSON');const productIds=new Set(tables.products.map(p=>p.id)),categoryIds=new Set(tables.categories.map(c=>c.id));if(productIds.size!==tables.products.length||categoryIds.size!==tables.categories.length)throw Error('商品或分類編號重複');if(tables.products.some(p=>!categoryIds.has(p.category_id)))throw Error('有商品找不到所屬分類');if(tables.product_images.some(p=>!productIds.has(p.product_id)))throw Error('有照片紀錄找不到所屬商品');const needed=new Set();for(const p of tables.product_images)for(const k of ['original_key','display_key','thumb_key'])if(p[k])needed.add(p[k]);for(const m of tables.published_media)if(m.image_key)needed.add(m.image_key);const missing=[...needed].filter(k=>!keys.has(k)),extra=[...keys].filter(k=>!needed.has(k));let chainValid=segments.length===0&&needed.size===0;if(segments.length&&segments.every(x=>typeof x.start==='string'&&typeof x.end==='string'&&typeof x.first==='string'&&typeof x.last==='string')){const byStart=new Map(segments.map(x=>[x.start,x]));let cursor='',visited=new Set(),count=0;while(byStart.has(cursor)&&!visited.has(cursor)){const seg=byStart.get(cursor);visited.add(cursor);count++;if(!(seg.first>cursor)||seg.last!==seg.end)break;cursor=seg.end;if(seg.hasMore===false){chainValid=count===segments.length;break}}}const manifestMatch=!!manifest&&keys.size===manifest.legacyImages&&totalBytes===manifest.legacyBytes&&Object.entries(manifest.tables).every(([name,count])=>Array.isArray(tables[name])&&tables[name].length===count);const report={format:'catalog-v12-backup-set-audit',manifestProvided:!!manifest,manifestMatch,createdAt:new Date().toISOString(),filesChecked:files.length,batches,images:keys.size,bytes:totalBytes,referencedImages:needed.size,missing,duplicates,unreferenced:extra,referencesVerified:!missing.length&&!duplicates.length,sequencePlausible:(batches===0&&needed.size===0)||(batches>0&&unfinishedBatches===batches-1&&emptyBatches===0&&chainValid),chainValid,complete:!!manifest&&manifestMatch&&chainValid&&!missing.length&&!duplicates.length&&emptyBatches===0,unfinishedBatches,emptyBatches};const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),link=document.createElement('a'),objectUrl=URL.createObjectURL(blob);link.href=objectUrl;link.download='整組備份核對報告_'+new Date().toISOString().slice(0,10)+'.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);status.textContent='核對完成：'+batches+' 批、'+keys.size+' 個照片檔案、'+needed.size+' 個被引用的檔案；缺少 '+missing.length+'、重複 '+duplicates.length+'、未引用 '+extra.length+'。'+(report.complete?'備份清單數量、批次連續性、照片校驗碼與資料參照均通過；但尚未驗證實際還原。':report.referencesVerified&&report.sequencePlausible?'已選檔案的參照及校驗碼通過；缺少清單或清單不一致，尚不能證明備份完整。':'備份可能不完整，請下載報告核對。')}catch(e){status.textContent='核對失敗：'+e.message}finally{backupSetButton.disabled=false}});
  const batchVerify=$('#backupBatchVerifyFile');if(batchVerify)batchVerify.addEventListener('change',async()=>{const status=$('#backupBatchVerifyStatus'),file=batchVerify.files?.[0];if(!file)return;status.textContent='正在核對已下載的照片備份…';try{if(file.size>12*1024*1024)throw Error('批次檔案超過 12 MiB 安全檢查上限');const b=JSON.parse(await file.text());if(b.format!=='catalog-v12-d1-photo-batch'||!Array.isArray(b.images)||b.images.length>10)throw Error('不是支援的 D1 照片批次檔案');for(const photo of b.images){if(typeof photo.data!=='string'||typeof photo.sha256!=='string'||!Number.isSafeInteger(photo.size)||photo.size<1||photo.size>524288)throw Error('照片項目格式不正確');const raw=atob(photo.data),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));if(bytes.length!==photo.size)throw Error('照片檔案大小不符：'+photo.key);const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');if(hash!==photo.sha256)throw Error('照片校驗碼不符：'+photo.key)}status.textContent='驗證通過：'+b.images.length+' 個照片檔案；這僅確認此批檔案內容，並非完整還原測試。'}catch(e){status.textContent='驗證失敗：'+e.message}});
  const resetBatch=$('#backupPhotoReset');if(resetBatch)resetBatch.addEventListener('click',()=>{if(!confirm('確定重新從第一批開始？已下載的檔案不會刪除，請避免重複混用批次。'))return;try{sessionStorage.removeItem('catalogD1BackupProgress')}catch{}backupPage()});
  let selected=null;$('#backupFile').addEventListener('change',async e=>{selected=e.target.files?.[0]||null;$('#backupInspect').disabled=!selected;$('#backupInspectResult').textContent=selected?`${selected.name}（${(selected.size/1024/1024).toFixed(2)} MB）`:'尚未選擇備份檔'});
  $('#backupInspect').addEventListener('click',async()=>{const b=$('#backupInspect');b.disabled=true;try{if(!selected)throw Error('請先選擇備份檔');if(selected.size>32*1024*1024)throw Error('目前備份檢查上限為 32 MB');const backup=JSON.parse(await selected.text());const r=await api('/admin/backup/inspect',{method:'POST',body:JSON.stringify({backup})});const x=r.summary;$('#backupInspectResult').innerHTML=`<div class="notice">備份檔格式正確。<br>建立時間：${esc(r.created_at||'未提供')}<br>產品：${x.products??0} 款・分類：${x.categories??0} 個・照片：${x.photos??0} 張<br>原始照片總量：約 ${((x.image_bytes||0)/1024/1024).toFixed(2)} MB<br><b>${esc(r.note)}</b></div>`;notify('備份完整性檢查通過')}catch(e){$('#backupInspectResult').textContent='檢查失敗：'+e.message;notify('備份檢查失敗')}finally{b.disabled=!selected}})
 }
 async function orderPage(offset=0){
  content.innerHTML=intro('訂單管理','正在載入訂單…');
  try{
   const [bank, list]=await Promise.all([
    api('/admin/checkout/settings'),
    api('/admin/checkout/orders?offset='+offset),
   ]);
   if(page!=='orders')return;
   const settings=bank.settings||{};
   const labels={pending:'待匯款',paid:'已收款',shipped:'已寄出',cancelled:'已取消'};
   content.innerHTML=intro('訂單管理','確認實際入帳後再標記收款。')+
    `<form id="bank-settings" class="card">
     <h3>銀行匯款設定</h3>
     <label>銀行名稱與代碼<input name="bank" maxlength="60" placeholder="例如 000 銀行名稱" value="${esc(settings.bank_name)}"></label>
     <label>收款帳號<input name="account" inputmode="numeric" maxlength="20" pattern="[0-9]{8,20}" value="${esc(settings.bank_account)}"></label>
     <label><input type="checkbox" name="enabled" ${settings.enabled?'checked':''}> 啟用網站下單</label>
     <button type="submit" class="primary">儲存</button>
    </form>
    <section class="card"><h3>最近訂單</h3>
    ${list.orders.map((order,index)=>{
     const buyer=JSON.parse(order.customer);
     const items=JSON.parse(order.lines);
     const deliveryLabel={seven:'7‑ELEVEN',family:'全家',postal:'郵局宅配到府'}[order.shipping_method];
     const destination=order.shipping_method==='postal'?buyer.address:buyer.store;
     const amount=(order.subtotal+order.shipping_fee).toLocaleString('zh-TW');
     const next=order.status==='pending'?'paid':order.status==='paid'?'shipped':'';
     return `<article><h4>${esc(order.order_number)} ・ ${labels[order.status]}</h4>
      <p>${esc(order.placed_at)} UTC ・ NT$ ${amount}</p>
      <p>${esc(buyer.name)} ・ ${esc(buyer.phone)} ・ ${esc(deliveryLabel)} ${esc(destination)}</p>
      <ul>${items.map(item=>`<li>${esc(item.sku)} ${esc(item.name)} ・ ${esc(item.variant)} × ${item.quantity}</li>`).join('')}</ul>
      <p>匯款末五碼：${esc(order.transfer_suffix||'尚未回報')}${order.tracking?' ・ 寄件編號：'+esc(order.tracking):''}</p>
      ${next?`<form data-order-index="${index}" data-next="${next}">
        ${next==='shipped'?'<label>寄件編號<input name="tracking" required maxlength="80"></label>':''}
        <button type="submit" class="primary" value="${next}">${labels[next]}</button>
        ${next==='paid'?'<button type="submit" value="cancelled">取消訂單</button>':''}
       </form>`:''}</article>`;
    }).join('')||'<p>目前沒有訂單。</p>'}
    ${offset?'<button type="button" id="orders-prev">上一頁</button>':''}
    ${list.hasMore?'<button type="button" id="orders-next">下一頁</button>':''}</section>`;
   const form=$('#bank-settings');
   form.addEventListener('submit',async event=>{
    event.preventDefault();
    const data=new FormData(form);
    event.submitter.disabled=true;
    try{
     await api('/admin/checkout/settings',{method:'PUT',body:JSON.stringify({
      bank:data.get('bank'),account:data.get('account'),enabled:data.has('enabled'),
     })});
     notify('已儲存匯款設定');
    }catch(error){notify(error.message)}
    finally{event.submitter.disabled=false}
   });
   for(const orderForm of content.querySelectorAll('[data-order-index]')){
    orderForm.addEventListener('submit',async event=>{
     event.preventDefault();
     const button=event.submitter;
     const order=list.orders[Number(orderForm.dataset.orderIndex)];
     if(button.value==='cancelled'&&!confirm('確定取消這筆訂單？'))return;
     if(button.value==='paid'&&!confirm('已核對實際入帳金額？'))return;
     button.disabled=true;
     try{
      await api('/admin/checkout/orders',{method:'PUT',body:JSON.stringify({
       number:order.order_number,from:order.status,status:button.value,tracking:new FormData(orderForm).get('tracking'),
      })});
      notify('訂單已更新');
      if(page==='orders')await orderPage(offset);
     }catch(error){notify(error.message)}
     finally{button.disabled=false}
    });
   }
   $('#orders-prev')?.addEventListener('click',()=>orderPage(Math.max(0,offset-50)));
   $('#orders-next')?.addEventListener('click',()=>orderPage(offset+50));
  }catch(error){
   if(page==='orders')content.innerHTML=intro('訂單管理',esc(error.message));
  }
 }
 async function bindStoreDetails(){
  const form=$('#storeDetailsForm'), status=$('#storeDetailsStatus');
  const labels={"name":"登記行號全名","taxId":"統一編號","owner":"負責人","address":"營業地址","phone":"客服電話","email":"客服信箱"};
  try{
   const {details}=await api('/admin/store-details');
   for(const key of Object.keys(labels))form.elements.namedItem(key).value=details?.[key]||'';
   status.textContent='填好後可預覽，再確認公開。';
   form.hidden=false;
  }catch(error){status.textContent='讀取失敗：'+error.message;return;}
  form.addEventListener('submit',async event=>{
   event.preventDefault();
   const payload=Object.fromEntries(new FormData(form));
   const preview=Object.entries(labels).map(([key,label])=>label+'：'+payload[key].trim()).join('\n');
   if(!confirm('以下資料將顯示在公開購物須知：\n\n'+preview+'\n\n確認公開嗎？'))return;
   const button=event.submitter;
   button.disabled=true;
   try{
    await api('/admin/store-details',{method:'PUT',body:JSON.stringify(payload)});
    status.textContent='已更新公開的購物須知。';
   }catch(error){status.textContent='儲存失敗：'+error.message;}
   finally{button.disabled=false;}
  });
 }
 async function settingsPage(){
  content.innerHTML=intro('系統設定','管理網站資訊及免費額度警告門檻。')+'<section class="panel"><p id="settingsStatus">正在載入設定…</p><form id="settingsForm" hidden><label class="field">網站名稱<input name="site_name" maxlength="100"></label><label class="field">網站介紹<textarea name="site_description" maxlength="300"></textarea></label><label class="field">品牌主色（例如 #225588）<input name="brand_color" maxlength="7" placeholder="#225588"></label><label class="field">聯絡文字<input name="contact_text" maxlength="200"></label><label class="field">聯絡網址<input name="contact_url" maxlength="500" type="url"></label><label class="field">LOGO 圖片網址<input name="logo_url" maxlength="500" type="url"></label><label class="field">專案名稱<input name="project_name" maxlength="100"></label><label class="field">搜尋引擎收錄<select name="noindex"><option value="true">不希望被搜尋引擎收錄（noindex）</option><option value="false">允許搜尋引擎收錄</option></select></label><label class="field">用量警告門檻（50～95%）<input name="warning_percent" type="number" min="50" max="95" value="80"></label><button class="primary" type="submit">儲存設定</button></form></section><section class="panel"><h3>店家與客服資訊</h3><p>請填登記資料與可公開的客服聯絡方式。</p><p id="storeDetailsStatus" role="status">正在載入…</p><form id="storeDetailsForm" hidden><label class="field">登記行號全名<input name="name" maxlength="120"  required></label><label class="field">統一編號<input name="taxId" maxlength="8" inputmode="numeric" pattern="[0-9]{8}" required></label><label class="field">負責人<input name="owner" maxlength="80"  required></label><label class="field">營業地址<input name="address" maxlength="240"  required></label><label class="field">客服電話<input name="phone" maxlength="40" type="tel" required></label><label class="field">客服信箱<input name="email" maxlength="160" type="email" required></label><button class="primary" type="submit">預覽並公開</button></form></section>';
  bindStoreDetails();
  const form=$('#settingsForm'),status=$('#settingsStatus');
  try{const r=await api('/admin/settings');for(const [k,v] of Object.entries(r.settings||{})){const el=form.elements.namedItem(k);if(el)el.value=v}status.textContent='設定已載入；未填寫的資料不會自行編造。';form.hidden=false}
  catch(e){status.textContent='讀取設定失敗：'+e.message;return}
  form.addEventListener('submit',async e=>{e.preventDefault();const payload=Object.fromEntries(new FormData(form).entries());const btn=form.querySelector('button[type=submit]');btn.disabled=true;status.textContent='正在儲存…';try{await api('/admin/settings',{method:'PUT',body:JSON.stringify(payload)});status.textContent='設定已安全儲存。公開網站呈現仍須經發布流程確認。'}catch(err){status.textContent='儲存失敗：'+err.message}finally{btn.disabled=false}});
 }
 function simplePage(title,desc,note){content.innerHTML=intro(title,desc)+`<div class="notice">${note}</div><section class="panel"><h3>功能狀態</h3><p>這個模組已納入管理介面導覽，尚未連接正式雲端 API。完成部署前不會假裝資料已儲存或操作已成功。</p></section>`}
 function bindActions(){content.querySelectorAll('[data-action="add"]').forEach(b=>b.addEventListener('click',()=>productModal()));content.querySelectorAll('[data-action="addcat"]').forEach(b=>b.addEventListener('click',()=>categoryModal()));content.querySelectorAll('[data-goto]').forEach(b=>b.addEventListener('click',()=>{page=b.dataset.goto;document.querySelector(`[data-page="${page}"]`).click()}));bindEdit()}
 function bindEdit(){
  content.querySelectorAll('[data-delete-product]').forEach(button=>button.addEventListener('click',async()=>{
   const product=products.find(p=>String(p.id)===button.dataset.deleteProduct);
   if(!product||uploadingPhotos)return;
   if(!confirm('確定永久刪除「'+product.name+'」？商品與照片紀錄會從後台移除，無法復原。'))return;
   button.disabled=true;
   try{
    await api('/admin/products/'+product.id,{method:'DELETE',body:'{"confirm":true}'});
    await load();
    notify('已永久刪除');
   }catch(e){notify('刪除失敗：'+e.message);button.disabled=false;}
  }));
  content.querySelectorAll('[data-edit]').forEach(b=>b.addEventListener('click',()=>productModal(products.find(p=>String(p.id)===b.dataset.edit))));
  content.querySelectorAll('[data-publish],[data-archive]').forEach(button=>button.addEventListener('click',async()=>{
   if(uploadingPhotos)return;
   const archive=!!button.dataset.archive;
   if(archive&&!confirm('確定下架這款商品？'))return;
   button.disabled=true;
   try{
    await updatePublication(button.dataset.archive||button.dataset.publish,archive);
    await load();
    notify(archive?'商品已下架':'商品已公開');
   }catch(e){notify((archive?'下架失敗：':'公開失敗：')+e.message);button.disabled=false}
  }));
 }
 function updatePublication(id,archive=false){
  return api(`/admin/products/${id}/${archive?'archive':'publish'}`,{method:'POST',body:'{}'});
 }
 function openModal(title,html,onSave){$('#modalTitle').textContent=title;$('#modalBody').innerHTML=html;$('#modal').hidden=false;$('#modalClose').onclick=()=>$('#modal').hidden=true;$('#modalBody').querySelector('[data-cancel]')?.addEventListener('click',()=>$('#modal').hidden=true);$('#modalBody').querySelector('[data-save]')?.addEventListener('click',onSave)}
 const sizeOptions = ['XS', 'S', 'M', 'L', 'XL', '2L', '3L', '4L'];
 function productModal(p){
   const existingSize = p?.series || '';
   const [existingStart, existingEnd = '', ...extra] = existingSize.split('–');
   const standardSize = !extra.length && (sizeOptions.includes(existingStart)
     ? (!existingEnd || sizeOptions.indexOf(existingEnd) > sizeOptions.indexOf(existingStart))
       && existingSize === (existingEnd ? existingStart + '–' + existingEnd : existingStart)
     : existingSize === '' || existingSize === 'F');
   const start = standardSize ? existingStart : 'custom';
   const end = standardSize ? existingEnd : '';
   const options = selected => sizeOptions.map(size =>
     `<option value="${size}" ${size === selected ? 'selected' : ''}>${size}</option>`
   ).join('');
   openModal(p?'編輯產品':'新增產品',`<div class="form-grid"><label class="field">產品編號 SKU<input id="fSku" ${p?'readonly':''} value="${esc(p?.sku||'')}" required></label>${p?`<label class="field">產品名稱<input id="fName" value="${esc(p.name||'')}" required></label>`:''}<label class="field">規格（最小碼）<select id="fSizeStart"><option value="">請選擇</option>${options(start)}<option value="F" ${start === 'F' ? 'selected' : ''}>F（均碼）</option><option value="custom" ${start === 'custom' ? 'selected' : ''}>自訂</option></select></label><label class="field">最大碼<select id="fSizeEnd"><option value="">單一尺寸</option>${options(end)}</select></label><label class="field wide" id="fCustomSizeField" hidden>自訂規格<input id="fCustomSize" value="${esc(standardSize ? '' : existingSize)}" placeholder="例如 M、XL"></label><label class="field">分類<select id="fCategory">${(categories.length?categories:[{name:'未分類'}]).map(c=>`<option ${c.name===p?.category?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label><label class="field">季節<select id="fSeason" required><option value="">請選擇季節</option><option value="春夏" ${p?.season==='春夏'?'selected':''}>春夏</option><option value="秋冬" ${p?.season==='秋冬'?'selected':''}>秋冬</option></select></label><label class="field">展示區<select id="fDisplayArea"><option value="catalog">一般型錄</option><option value="preorder" ${p?.preorder?'selected':''}>限量預售</option></select></label><label class="field wide">不二價（NT$）<input id="fPrice" inputmode="numeric" maxlength="9" value="${esc(p?.price||'')}" placeholder="例如 590"></label><label class="field wide">商品顏色<textarea id="fSpec" rows="4">${esc(p?.specification||'')}</textarea></label><label class="field wide">內部備註（不公開）<textarea id="fNote" rows="2">${esc(p?.internal_note||'')}</textarea></label></div><div class="modal-actions"><button class="soft-btn" data-cancel>取消</button><button class="primary" data-save>${p?(p.photos&&publishedSkus.includes(p.sku)?'儲存並更新公開型錄':'儲存'):'儲存並上傳照片'}</button></div>`,async()=>{const first = $('#fSizeStart').value;
 const last = $('#fSizeEnd').value;
 if (sizeOptions.includes(first) && last && sizeOptions.indexOf(last) < sizeOptions.indexOf(first)) {
   return notify('最大碼不可小於最小碼');
 }
 const series = first === 'custom' ? $('#fCustomSize').value
   : (sizeOptions.includes(first) && last && first !== last ? first + '–' + last : first);
 const sku=$('#fSku').value.trim(),price=$('#fPrice').value.trim();
 const season=$('#fSeason').value;
 if(!season) return notify('請選擇春夏或秋冬');
 const body={sku,season,preorder:$('#fDisplayArea').value==='preorder',name:p?$('#fName').value.trim():sku,category:$('#fCategory').value,series,price,specification:$('#fSpec').value,internal_note:$('#fNote').value};
 if(!body.sku||!body.name)return notify(p?'產品名稱為必填':'產品編號為必填');
 if(!/^\d{0,9}$/.test(price))return notify('不二價請填寫新台幣整數金額');
 const save=$('#modalBody [data-save]');
 if(save.disabled)return;
 save.disabled=true;
 try{
  const saved=await api(p?`/admin/products/${p.id}`:'/admin/products',{method:p?'PUT':'POST',body:JSON.stringify(body)});
  $('#modal').hidden=true;
  let message='商品資料已儲存';
  if(p?.photos&&publishedSkus.includes(p.sku)){
   try{await updatePublication(p.id);message='公開型錄已更新'}
   catch(e){message='資料已儲存，公開更新失敗：'+e.message+'。請重新開啟商品並儲存。'}
  }
  await load();
  if(!p&&products.some(product=>product.id===saved.id)){
   selectedPhotoProduct=String(saved.id);
   document.querySelector('[data-page="photos"]').click();
  }
  notify(message);
 }catch(e){notify('尚未儲存：'+e.message)}
 finally{save.disabled=false}
 });
   const startField = $('#fSizeStart');
   const endField = $('#fSizeEnd');
   const updateSizeFields = () => {
     endField.disabled = !sizeOptions.includes(startField.value);
     if (endField.disabled) endField.value = '';
     $('#fCustomSizeField').hidden = startField.value !== 'custom';
   };
   startField.addEventListener('change', updateSizeFields);
   updateSizeFields();
 }
 function categoryModal(){openModal('新增分類','<label class="field">分類名稱<input id="catName" required></label><div class="modal-actions"><button class="soft-btn" data-cancel>取消</button><button class="primary" data-save>新增分類</button></div>',async()=>{const name=$('#catName').value.trim();if(!name)return notify('請輸入分類名稱');try{await api('/admin/categories',{method:'POST',body:JSON.stringify({name})});$('#modal').hidden=true;await load();notify('分類已新增')}catch(e){notify('尚未新增：'+e.message)}})}
 $('#modal').addEventListener('click',e=>{if(e.target===$('#modal'))$('#modal').hidden=true});
 // First ask the backend whether a valid session exists.
 load();
})();
