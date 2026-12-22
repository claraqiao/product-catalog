const base = 'https://product-catalog.clara0189.workers.dev/';
const brand = '亞緹服飾 YATI';
const xml = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const photo = src => /^\/media\/public\/display\/[a-zA-Z0-9_/-]+\.(jpg|webp)$/.test(src) ? base.slice(0,-1)+src : null;
const label = category => category && category !== '未分類' ? category : '服飾';

// Only public fields from the last published snapshot. Never query draft products.
export async function collections(db, {isClearanceSku, isPreorder, productSeason}) {
  const row = await db.prepare('SELECT payload_json FROM published_catalog WHERE id=1').first();
  const products = JSON.parse(row.payload_json).products;
  const pages = new Map();
  function add(key, title, item) {
    if (!pages.has(key)) pages.set(key,{key,title,items:[]});
    if (item) pages.get(key).items.push(item);
  }
  add('', '女裝線上購物');
  for (const p of products) {
    const images = (p.images || []).map(im=>photo(im.src)).filter(Boolean);
    if (isClearanceSku(p.sku)) {
      for (const im of p.images || []) {
        const src = photo(im.src);
        if (src) add('?view=sale','特價女裝出清',{name:im.alt || '特價女裝',images:[src]});
      }
      continue;
    }
    const item = {name:p.name || p.sku, images, category:label(p.category)};
    if (isPreorder(p)) {
      add('?view=preorder','限量預售女裝',item);
      continue;
    }
    add('', '', item);
    if (p.category && p.category !== '未分類')
      add('?category='+encodeURIComponent(p.category),'女裝'+p.category,item);
    const season = productSeason(p);
    if (season) add('?season='+encodeURIComponent(season),season+'女裝',item);
  }
  return pages;
}

export function sitemap(pages, method) {
  const entries = [];
  const seen = new Set();
  // Prefer the most specific collection for each published photo.
  for (const page of [...pages.values()].sort((a,b)=>Number(b.key.startsWith('?category='))-Number(a.key.startsWith('?category=')))) {
    const links = [];
    for (const item of page.items) for (const src of item.images) {
      if (seen.has(src) || links.length >= 1000) continue;
      links.push('<image:image><image:loc>'+xml(src)+'</image:loc></image:image>');
      seen.add(src);
    }
    entries.push('<url><loc>'+xml(base+page.key)+'</loc>'+links.join('')+'</url>');
  }
  const body = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">'+entries.join('\n')+'</urlset>';
  return new Response(method==='HEAD'?null:body,{headers:{'content-type':'application/xml; charset=utf-8','cache-control':'public, max-age=60'}});
}

export function searchHead(html, url, pages, headers) {
  const params = url.searchParams;
  const view = params.get('view');
  const key = ['sale','preorder'].includes(view) ? '?view='+view :
    params.get('category') ? '?category='+encodeURIComponent(params.get('category')) :
    params.get('season') ? '?season='+encodeURIComponent(params.get('season')) : '';
  const page = pages.get(key);
  if (!page || !page.items.length) {
    headers.set('x-robots-tag','noindex, follow');
    return html;
  }
  const canonical = base+key;
  const categories = [...new Set(page.items.map(x=>x.category).filter(Boolean))].join('、');
  const audience = '熟齡女裝・氣質穿搭';
  const title = !key
    ? audience + '｜'+(categories || '線上選購')+'｜'+brand
    : page.title + (key.startsWith('?category=') || key.startsWith('?season=') ? '｜日常氣質穿搭' : '')+'｜'+brand;
  const description = key==='?view=sale'
    ? '逛亞緹服飾 YATI 特價女裝出清，查看商品照片、優惠價格、尺寸與顏色，運費依官網標示。'
    : '逛'+brand+' 的'+(!key?'熟齡女裝與日常氣質穿搭':page.title)+(categories && !key.startsWith('?category=')?'，選購'+categories.slice(0,65):'')+'。查看商品照片、款號、顏色及尺寸。'+(view==='preorder'?'預售款需先確認供貨。':'一般商品一件免運，特殊商品依官網標示。');
  const site = {'@type':'WebSite','@id':base+'#website',url:base,name:brand,alternateName:'亞緹服飾'};
  const collection = {'@type':'CollectionPage',url:canonical,name:title,description,inLanguage:'zh-Hant-TW',isPartOf:{'@id':site['@id']}};
  if(key) collection.breadcrumb = {'@type':'BreadcrumbList', itemListElement:[brand,page.title].map((name,i)=>({
    '@type':'ListItem',position:i+1,name,item:i?canonical:base
  }))};
  if(!key) collection.hasPart = [...pages.values()].filter(p=>p.key).map(p=>({'@type':'CollectionPage',name:p.title,url:base+p.key}));
  const images = [...new Set(page.items.flatMap(x=>x.images))];
  collection.image = images.slice(0,8);
  const data = JSON.stringify({'@context':'https://schema.org','@graph':[site,collection]}).replaceAll('<','\\u003c');
  return html.replace(/<title>[^<]*<\/title>/,()=>'<title>'+xml(title)+'</title>')
    .replace(/<meta name="description" content="[^"]*">/,()=>'<meta name="description" content="'+xml(description)+'">')
    .replace(/<link rel="canonical" href="[^"]*">/,()=>'<link rel="canonical" href="'+xml(canonical)+'">')
    .replace(/<meta property="og:url" content="[^"]*">/,()=>'<meta property="og:url" content="'+xml(canonical)+'">')
    .replace('</head>',()=>'<script type="application/ld+json">'+data+'</script></head>');
}
