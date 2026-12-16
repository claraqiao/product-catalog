(async()=>{
 const grid=document.querySelector('#grid'),count=document.querySelector('#count'),empty=document.querySelector('#empty'),viewer=document.querySelector('#viewer'),large=document.querySelector('#large'),skuEl=document.querySelector('#viewsku'),pos=document.querySelector('#position'),prev=document.querySelector('#prev'),next=document.querySelector('#next');
 let products=[],shown=[],active=null,index=0,lastFocus=null,touchX=0,touchY=0,visibleCount=48,imageRequest=0;
 const managerPreview=location.pathname==='/admin/catalog-preview';
 const view=new URLSearchParams(location.search).get('view');
 const clearance=view==='sale', preorder=view==='preorder';
 if(clearance||preorder){
  document.body.classList.add(clearance?'clearance-view':'preorder-view');
  const link=document.querySelector(clearance?'#clearance-link':'#preorder-link');
  link.textContent='返回商品型錄';
  link.href='/';
  const tools=document.querySelector('.tools');
  const bar=document.createElement('div');
  bar.className='clearance-toolbar';
  tools.before(bar);
  bar.append(link);
  if(preorder){
   const title=document.createElement('h2');
   title.className='preorder-heading';
   title.textContent='限量預售';
   const notice=document.createElement('p');
   notice.className='preorder-notice';
   notice.textContent='預售提醒｜此區款式數量有限，請先確認款式、顏色與尺碼，確定喜歡再下單。收到商品如有瑕疵或寄錯，請聯絡我們處理。';
   bar.append(title,notice);
  }else bar.append(count);
  tools.hidden=true;
 }
 if(!managerPreview && !preorder){
  const backToTop=document.createElement('button');
  backToTop.type='button';
  backToTop.className='catalog-back-to-top';
  backToTop.textContent='↑ 回頂端';
  backToTop.hidden=true;
  document.body.append(backToTop);
  const target=document.querySelector(clearance?'#clearance-link':'main h1');
  if(!clearance && target)target.tabIndex=-1;
  const updateBackToTop=()=>{backToTop.hidden=window.scrollY<window.innerHeight*.75;};
  window.addEventListener('scroll',updateBackToTop,{passive:true});
  window.addEventListener('resize',updateBackToTop);
  window.addEventListener('pageshow',updateBackToTop);
  backToTop.addEventListener('click',()=>{
   target?.focus({preventScroll:true});
   window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  });
  updateBackToTop();
 }
 function recordStatistic(event){
  if(managerPreview)return;
  fetch('/catalog/statistics',{method:'POST',credentials:'omit',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify(event)}).catch(()=>{});
 }
 recordStatistic({type:'view',page:clearance?'sale':'catalog'});
 const favoriteKey='catalog-favorites-v1';
 function loadFavorites(){try{const v=JSON.parse(localStorage.getItem(favoriteKey)||'[]');return new Set(Array.isArray(v)?v.filter(x=>typeof x==='string').slice(0,2000):[])}catch{return new Set()}}
 const favorites=loadFavorites();let season='', selectedCategory='';
 const seasonButtons=document.querySelectorAll('[data-season]');
 for(const button of seasonButtons){
   button.addEventListener('click',()=>{
     season=season===button.dataset.season?'':button.dataset.season;
     filter();
   });
 }
 function persistFavorites(){try{localStorage.setItem(favoriteKey,JSON.stringify([...favorites]))}catch{}}
 function toggleFavorite(sku){if(favorites.has(sku))favorites.delete(sku);else{favorites.add(sku);recordStatistic({type:'favorite',sku})}persistFavorites();if(active?.sku===sku)syncViewerFavorite();filter()}
 function syncViewerFavorite(){const button=document.querySelector('#viewer-favorite');if(!active)return;const selected=favorites.has(active.sku);button.setAttribute('aria-pressed',String(selected));button.textContent=selected?'♥ 已收藏':'♡ 收藏這款'}

 document.querySelector('#share-catalog').addEventListener('click',async()=>{const status=document.querySelector('#catalog-share-status');status.textContent='';const url=new URL(clearance?'/?view=sale':preorder?'/?view=preorder':'/',location.origin).href;try{if(navigator.share){await navigator.share({title:document.title,url});return}if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);status.textContent='型錄網址已複製';return}status.textContent='請複製瀏覽器網址分享'}catch(e){if(e?.name!=='AbortError')status.textContent='分享未完成，請複製瀏覽器網址'}});
 const imageCache=new Map();
 // Browsing preferences are optional: private mode or disabled storage must not break the catalog.
 const stateKey=managerPreview?'catalog-preview-browse-v1':'catalog-browse-v1';
 function readBrowseState(){try{const value=JSON.parse(sessionStorage.getItem(stateKey)||'{}');return value&&typeof value==='object'?value:{}}catch{return {}}}
 function saveBrowseState(){if(preorder)return;try{sessionStorage.setItem(stateKey,JSON.stringify({category:selectedCategory,pageSize:pageSize.value,columns:grid.classList.contains('two')?2:3}))}catch{}}
 const savedBrowse=readBrowseState();

 function photoDescription(p,im,i){
   const clean=value=>String(value||'').trim().replace(/\s*\n\s*/g,'、').slice(0,80);
   const info=clearance?im.offer:p;
   const category=p.category && p.category!=='未分類'?p.category:'';
   const name=clean(p.name);
   const number=clean(displaySku(p));
   const parts=clearance?['特價女裝',clean(im.alt)||clean(info?.name)]:
     [(preorder?'限量預售':clean(p.season))+'女裝'+category,
      name!==number?name:'',number?'款號 '+number:''];
   if(!clearance && im.alt && ![p.name,p.sku].includes(im.alt))parts.push(clean(im.alt));
   if(info?.specification)parts.push('可選顏色 '+clean(info.specification));
   if(info?.series)parts.push('尺寸 '+clean(info.series));
   if(!clearance && p.images.length>1)parts.push('第 '+(i+1)+' 張');
   return parts.filter(Boolean).join('，');
 }
 function imageSource(im){return im.src||im.display||im.thumb;}
 function loadPhoto(src){if(imageCache.has(src))return imageCache.get(src);const job=new Promise((resolve,reject)=>{const im=new Image();im.onload=async()=>{try{if(im.decode)await im.decode();resolve(im)}catch{resolve(im)}};im.onerror=()=>reject(Error('photo failed'));im.src=src;});imageCache.set(src,job);job.catch(()=>imageCache.delete(src));if(imageCache.size>12)imageCache.delete(imageCache.keys().next().value);return job;}
 const pageSizeLabel=document.createElement('label');pageSizeLabel.className='page-size-label';pageSizeLabel.htmlFor='page-size';pageSizeLabel.textContent='每次顯示 ';const pageSize=document.createElement('select');pageSize.id='page-size';pageSize.setAttribute('aria-label','每次顯示商品數量');for(const n of [24,48]){const o=document.createElement('option');o.value=String(n);o.textContent=n+' 款';if(n===48)o.selected=true;pageSize.append(o)}pageSizeLabel.append(pageSize);const pagingControls=document.querySelector('.paging-controls');const sortLabel=document.createElement('label');sortLabel.className='sort-label';sortLabel.textContent='排序 ';const sort=document.createElement('select');sort.id='catalog-sort';sort.setAttribute('aria-label','商品排序');for(const [value,label] of [['default','原本順序'],['sku','商品編號'],['name','商品名稱'],['series','系列名稱']]){const o=document.createElement('option');o.value=value;o.textContent=label;sort.append(o)}sortLabel.append(sort);sort.addEventListener('change',filter);pageSize.addEventListener('change',()=>{visibleCount=Number(pageSize.value);saveBrowseState();render()});
 if(managerPreview){
   const columns=document.createElement('button');
   columns.id='cols';
   columns.type='button';
   columns.textContent='2 / 3 欄';
   grid.classList.add('preview-grid');
   grid.classList.toggle('two',savedBrowse.columns===2||(savedBrowse.columns!==3&&matchMedia('(max-width: 767px)').matches));
   columns.addEventListener('click',()=>{grid.classList.toggle('two');saveBrowseState()});
   pagingControls.append(sortLabel,pageSizeLabel,columns);
 }
 const retry=document.createElement('button');retry.type='button';retry.className='load-more';retry.textContent='重新載入商品';retry.hidden=true;retry.addEventListener('click',()=>location.reload());grid.after(retry);
 const more=document.createElement('button');more.type='button';more.id='load-more';more.className='load-more';more.textContent='顯示更多產品';more.hidden=true;grid.after(more);
 try{
  const response=await fetch('/catalog/settings.json',{cache:'no-cache'});
  if(response.ok){
   const settings=await response.json();
   const title=typeof settings.site_name==='string'?settings.site_name.trim():'';
   if(title){if(managerPreview||!document.querySelector('script[type="application/ld+json"]'))document.title=title;document.querySelector('.brand-wordmark img').alt=title;}
   if(typeof settings.logo_url==='string'&&/^https:\/\//i.test(settings.logo_url)){
    const logo=document.createElement('img');logo.src=settings.logo_url;logo.alt=title?title+' 標誌':'網站標誌';logo.className='site-logo';logo.loading='lazy';logo.referrerPolicy='no-referrer';document.querySelector('.brand').prepend(logo);
   }
   if(/^#[0-9a-fA-F]{6}$/.test(settings.brand_color||''))document.documentElement.style.setProperty('--brand',settings.brand_color);
   if(!managerPreview&&settings.noindex==='false')document.querySelector('meta[name="robots"]')?.setAttribute('content','index,follow');
   const url=settings.contact_url;
   if(settings.contact_text&&typeof url==='string'&&/^https?:\/\//.test(url)){
    const link=document.createElement('a');link.href=url;link.textContent=settings.contact_text;link.rel='noopener noreferrer';link.target='_blank';document.querySelector('.intro').append(link);
   }
  }
 }catch{/* Site stays readable if settings are temporarily unavailable. */}
 try{const r=await fetch('/catalog/products.json',{cache:'no-cache'});if(!r.ok)throw Error('catalog');const data=await r.json();if(!Array.isArray(data))throw Error('invalid catalog');products=data.filter(p=>p&&Boolean(p.clearance)===clearance&&(clearance||Boolean(p.preorder)===preorder)&&typeof p.sku==='string'&&typeof p.name==='string').map(p=>({...p,images:Array.isArray(p.images)?p.images.filter(im=>im&&typeof (im.src||im.display||im.thumb)==='string'):[]}));}catch(e){count.textContent='產品資料暫時無法載入，請檢查網路後重試。';retry.hidden=false;return;}
 const shortcuts=document.querySelector('#category-shortcuts');
 const categoryValues=['',...[...new Set(products.map(p=>p.category).filter(Boolean))].sort()];
 for(const value of categoryValues){const b=document.createElement('button');b.type='button';b.className='category-shortcut';const total=value?products.filter(p=>p.category===value).length:products.length;b.textContent=(value||'全部商品')+' ('+total+')';b.dataset.category=value;b.addEventListener('click',()=>{selectedCategory=value;filter();grid.scrollIntoView({behavior:'smooth',block:'start'})});shortcuts.append(b)}
 function filter(){for(const button of seasonButtons)button.setAttribute('aria-pressed',String(button.dataset.season===season));shortcuts.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.category===selectedCategory)));saveBrowseState();shown=products.filter(p=>(!season||p.season===season)&&(!selectedCategory||p.category===selectedCategory));if(sort.value==='sku')shown.sort((a,b)=>String(a.sku||'').localeCompare(String(b.sku||''),'zh-Hant',{numeric:true}));if(sort.value==='name')shown.sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'zh-Hant',{numeric:true}));if(sort.value==='series')shown.sort((a,b)=>String(a.series||'').localeCompare(String(b.series||''),'zh-Hant',{numeric:true}));visibleCount=managerPreview?Number(pageSize.value):Infinity;render();}
 const formatPrice=price=>'NT$ '+Number(price).toLocaleString('zh-TW');
 function displaySku(product) {
   return product.sku === '2' && product.name?.trim() === '2596' ? '2596' : product.sku;
 }
 function appendCardDetails(container, product) {
   const details = document.createElement('div');
   details.className = 'product-card-details';
   for (const [label, field] of [['尺寸', product.series], ['顏色', product.specification]]) {
     const value = String(field ?? '').trim().replace(/\s*\r?\n\s*/g, '、');
     if (!value) continue;
     const detail = document.createElement('div');
     detail.className = 'product-card-detail';
     detail.textContent = label + ' ' + value;
     details.append(detail);
   }
   if (details.childElementCount) container.append(details);
 }
 const compareClearanceNumbers=(a,b)=>{
  if(!a||!b)return Number(!a)-Number(!b);
  return a.localeCompare(b,'en',{numeric:true});
 };
 function clearanceOrder(a,b){
  const number=image=>(image.alt||'').match(/^特價照片 ([0-9]+(?:-[0-9]+)?)$/)?.[1];
  return compareClearanceNumbers(number(a),number(b));
 }
 function renderClearance(append){
  const photos=products.flatMap(product=>product.images).sort(clearanceOrder);
  const gallery={sku:'',name:'特價專區',images:photos};
  const start=append?grid.children.length:0;
  if(!append)grid.replaceChildren();
  count.textContent='特價專區';
  empty.hidden=photos.length!==0;
  empty.textContent='目前沒有特價照片。';
  more.hidden=photos.length<=visibleCount;
  more.textContent='顯示更多照片';
  const fragment=document.createDocumentFragment();
  for(const [offset,image] of photos.slice(start,visibleCount).entries()){
   const card=document.createElement('article');
   card.className='item';
   const button=document.createElement('button');
   button.type='button';
   button.className='cover';
   button.setAttribute('aria-label','放大特價照片');
   const img=document.createElement('img');
   img.loading='lazy';
   img.decoding='async';
   img.src=image.thumb||imageSource(image);
   img.alt=photoDescription(gallery,image,start+offset);
   button.append(img);
   button.addEventListener('click',()=>openViewer(gallery,start+offset,button,true));
   const actions=document.createElement('div');
   actions.className='product-card-actions';
   const key=image.offer?.sku || 'sale-photo:'+imageSource(image);
   const favorite=document.createElement('button');
   favorite.type='button';
   favorite.className='favorite-toggle';
   favorite.setAttribute('aria-pressed',String(favorites.has(key)));
   favorite.textContent=favorites.has(key)?'♥ 收藏':'♡ 收藏';
   favorite.addEventListener('click',()=>toggleFavorite(key));
   actions.append(favorite);
   if(!managerPreview && image.offer){
    const price=document.createElement('span');
    price.textContent=formatPrice(image.offer.price);
    const add=document.createElement('button');
    add.type='button';
    add.className='add-cart';
    add.hidden=true;
    add.textContent='加入購物車';
    add.addEventListener('click',()=>document.dispatchEvent(new CustomEvent('catalog:add-cart',{detail:image.offer})));
    actions.append(price,add);
   }
   card.append(button,actions);
   fragment.append(card);
  }
  grid.append(fragment);
 }
 function render(append=false){if(clearance){renderClearance(append);return;}const start=append?grid.children.length:0;if(!append)grid.replaceChildren();count.hidden=!managerPreview;count.textContent=`共 ${shown.length} 款產品`;empty.hidden=shown.length!==0;if(!shown.length)empty.textContent=season?'找不到符合條件的'+season+'商品。':'找不到符合條件的商品，請試試其他分類。';if(preorder&&!shown.length)empty.textContent='目前沒有公開的預售商品。';more.hidden=shown.length<=visibleCount;more.textContent=`顯示更多產品（已顯示 ${Math.min(visibleCount,shown.length)} / ${shown.length}）`;const batch=document.createDocumentFragment();for(const p of shown.slice(start,visibleCount)){const card=document.createElement('article');card.className='item';const button=document.createElement('button');button.className='cover';button.type='button';button.setAttribute('aria-label',`放大檢視 ${p.sku} 照片`);const img=document.createElement('img');img.loading='lazy';img.decoding='async';if(p.images?.length){img.src=p.images[0].thumb||p.images[0].src;img.alt=photoDescription(p,p.images[0],0);img.addEventListener('error',()=>{img.remove();button.classList.add('no-photo');button.textContent='照片暫時無法顯示';button.disabled=true},{once:true});button.append(img);button.addEventListener('click',()=>openViewer(p,0,button));}else{button.classList.add('no-photo');button.textContent='照片準備中';button.disabled=true;}const info=document.createElement('div');info.className='info';const sku=document.createElement('div');sku.className='sku';sku.textContent=displaySku(p);const name=document.createElement('div');name.className='name';name.textContent=p.name;const heading = document.createElement('div');
 heading.className = 'product-card-heading';
 heading.append(sku);
 if (p.category) {
   const categoryText = document.createElement('span');
   categoryText.className = 'product-category';
   categoryText.textContent = p.category;
   heading.append(categoryText);
 }
 info.append(heading);
 if(p.price){const price=document.createElement('p');price.className='product-price';price.textContent='不二價 '+formatPrice(p.price);info.append(price)}appendCardDetails(info,p);if(p.name&&p.name.trim()!==displaySku(p).trim())info.append(name);const favorite=document.createElement('button');favorite.type='button';favorite.className='favorite-toggle';favorite.setAttribute('aria-pressed',String(favorites.has(p.sku)));favorite.setAttribute('aria-label',(favorites.has(p.sku)?'取消收藏 ':'收藏 ')+p.name);favorite.textContent=favorites.has(p.sku)?'♥ 收藏':'♡ 收藏';favorite.addEventListener('click',()=>toggleFavorite(p.sku));const actions=document.createElement('div');actions.className='product-card-actions';if(!managerPreview&&!preorder&&Number(p.price)>0){const add=document.createElement('button');add.className='add-cart';add.type='button';add.hidden=true;add.textContent='加入購物車';add.addEventListener('click',()=>document.dispatchEvent(new CustomEvent('catalog:add-cart',{detail:p})));actions.append(add);}actions.append(favorite);heading.append(actions);card.append(button,info);batch.append(card);}grid.append(batch);}
 function renderViewerThumbnails(){const strip=document.querySelector('#viewer-thumbnails');strip.replaceChildren();if(!active||clearance)return;active.images.forEach((im,i)=>{const b=document.createElement('button');b.type='button';b.className='viewer-thumb';b.setAttribute('aria-label','檢視第 '+(i+1)+' 張照片');b.setAttribute('aria-pressed',String(i===index));const image=document.createElement('img');image.src=im.thumb||imageSource(im);image.alt=photoDescription(active,im,i);image.loading='lazy';b.append(image);b.addEventListener('click',()=>{index=i;setImage();b.focus()});strip.append(b)});}
 function setImage(){const p=active,requestedIndex=index,im=p.images[requestedIndex],src=imageSource(im),request=++imageRequest;const status=document.querySelector('#image-error');status.hidden=true;skuEl.textContent=displaySku(p);pos.textContent=`${requestedIndex+1} / ${p.images.length}`;prev.disabled=requestedIndex===0;next.disabled=requestedIndex===p.images.length-1;document.querySelectorAll('#viewer-thumbnails button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===requestedIndex)));
 // Show the requested photo's own thumbnail until its decoded display image is ready.
 const thumb=im.thumb||src;large.src=thumb;large.alt=photoDescription(p,im,requestedIndex);large.hidden=false;
 large.setAttribute('aria-busy','true');
 loadPhoto(src).then(()=>{if(request!==imageRequest||active!==p||index!==requestedIndex||viewer.hidden)return;large.src=src;large.alt=photoDescription(p,im,requestedIndex);large.hidden=false;large.removeAttribute('aria-busy');}).catch(()=>{if(request!==imageRequest||active!==p||index!==requestedIndex||viewer.hidden)return;large.removeAttribute('aria-busy');status.hidden=false;});
 [requestedIndex-1,requestedIndex+1].filter(i=>i>=0&&i<p.images.length).forEach(i=>{loadPhoto(imageSource(p.images[i])).catch(()=>{});});}
 const infoButton=document.querySelector('#viewer-info'),infoPanel=document.querySelector('#viewer-panel');
 function showViewerInfo(show){
  infoPanel.hidden=!show;
  infoButton.setAttribute('aria-expanded',String(show));
  infoButton.textContent=show?'收起商品資訊':'商品資訊';
 }
 infoButton.addEventListener('click',()=>showViewerInfo(infoPanel.hidden));
 function openViewer(p,i,focus,fromLink=false){active=p;index=i;lastFocus=focus||document.activeElement;viewer.hidden=false;showViewerInfo(false);document.body.style.overflow='hidden';const details=document.querySelector('#view-details');details.replaceChildren();for(const [label,value] of [['商品名稱',p.name],['分類',p.category],['系列',p.series],['規格',p.specification],['不二價',p.price?formatPrice(p.price):'']]){if(!value)continue;const line=document.createElement('div');line.className='detail-line';const strong=document.createElement('strong');strong.textContent=label+'：';const span=document.createElement('span');span.textContent=String(value);line.append(strong,span);details.append(line)}renderViewerThumbnails();syncViewerFavorite();setImage();if(!fromLink)history.pushState(null,'','#product='+encodeURIComponent(p.sku));document.querySelector('#close').focus();}
 function closeViewer(fromLink=false){imageRequest++;viewer.hidden=true;active=null;document.body.style.overflow='';large.removeAttribute('src');large.removeAttribute('aria-busy');large.hidden=false;if(!fromLink&&location.hash.startsWith('#product='))history.replaceState(null,'',location.pathname+location.search);document.querySelector('#share-status').textContent='';if(lastFocus?.isConnected)lastFocus.focus();}
 async function shareProduct(){if(!active)return;const url=new URL((preorder?'/?view=preorder':'/')+'#product='+encodeURIComponent(active.sku),location.origin).href;const status=document.querySelector('#share-status');status.textContent='';try{if(navigator.share){await navigator.share({title:active.name||active.sku,url});return}if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);status.textContent='商品連結已複製';return}status.textContent='請複製網址列的商品連結'}catch(e){if(e?.name!=='AbortError')status.textContent='分享未完成，請複製網址列的商品連結'}}
 function move(n){if(!active)return;const target=Math.max(0,Math.min(active.images.length-1,index+n));if(target===index)return;index=target;setImage();}
 function syncProductLink(){let sku='';const hasProductHash=location.hash.startsWith('#product=');if(hasProductHash){try{sku=decodeURIComponent(location.hash.slice(9))}catch{}}const p=sku&&products.find(x=>x.sku===sku);count.hidden=!managerPreview&&(!hasProductHash||Boolean(p?.images?.length));if(p?.images?.length){if(active?.sku!==p.sku)openViewer(p,0,null,true);count.textContent=`共 ${shown.length} 款產品`}else{if(!viewer.hidden)closeViewer(true);if(hasProductHash)count.textContent='找不到這款已公開的商品，可能已下架或連結有誤。';else count.textContent=`共 ${shown.length} 款產品`}}
 window.addEventListener('popstate',syncProductLink);window.addEventListener('hashchange',syncProductLink);
 large.addEventListener('error',()=>{if(viewer.hidden)return;if(large.getAttribute('aria-busy')==='true')return;large.hidden=true;document.querySelector('#image-error').hidden=false;});document.querySelector('#retry-photo').addEventListener('click',()=>{if(!active)return;imageCache.delete(imageSource(active.images[index]));setImage()});document.querySelector('#viewer-favorite').addEventListener('click',()=>{if(active)toggleFavorite(active.sku)});document.querySelector('#share-product').addEventListener('click',shareProduct);more.addEventListener('click',()=>{visibleCount+=Number(pageSize.value);render(true);});prev.addEventListener('click',()=>move(-1));next.addEventListener('click',()=>move(1));document.querySelector('#close').addEventListener('click',()=>closeViewer());viewer.addEventListener('click',e=>{if(e.target===viewer)closeViewer()});
 document.addEventListener('keydown',e=>{if(viewer.hidden)return;if(e.key==='Escape'){e.preventDefault();closeViewer();return}if(e.key==='ArrowLeft'){e.preventDefault();move(-1)}if(e.key==='ArrowRight'){e.preventDefault();move(1)}if(e.key==='Home'&&active){e.preventDefault();index=0;setImage()}if(e.key==='End'&&active){e.preventDefault();index=active.images.length-1;setImage()}if(e.key==='Tab'){const controls=[document.querySelector('#close'),prev,infoButton,document.querySelector('#retry-photo'),...document.querySelectorAll('#viewer-thumbnails button'),document.querySelector('#viewer-favorite'),document.querySelector('#share-product'),next].filter(el=>!el.disabled&&!el.closest('[hidden]'));const first=controls[0],last=controls[controls.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}else if(!controls.includes(document.activeElement)){e.preventDefault();first.focus()}}});
 viewer.addEventListener('touchstart',e=>{touchX=e.changedTouches[0].clientX;touchY=e.changedTouches[0].clientY},{passive:true});viewer.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-touchX,dy=e.changedTouches[0].clientY-touchY;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.3)move(dx<0?1:-1)},{passive:true});
 if(managerPreview){
   if([24,48].includes(Number(savedBrowse.pageSize)))pageSize.value=String(savedBrowse.pageSize);
 }
 if(!clearance)sort.value='name';
 if(!preorder&&categoryValues.includes(savedBrowse.category))selectedCategory=savedBrowse.category;
 if(!managerPreview&&!clearance&&!preorder){
   const params=new URLSearchParams(location.search);
   const category=params.get('category'), requestedSeason=params.get('season');
   if(category&&categoryValues.includes(category))selectedCategory=category;
   else if(requestedSeason&&products.some(p=>p.season===requestedSeason)){
     selectedCategory='';season=requestedSeason;
   }
 }
 filter();if(!clearance)syncProductLink();
})();
