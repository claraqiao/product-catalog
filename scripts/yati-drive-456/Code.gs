/**
 * YATI — Google Drive 456 sequential photo API.
 * Deploy this file as the existing Apps Script web app.
 * First batch starts at 2572; each successful commit advances exactly six files.
 */
const FOLDER_ID = '1tqHYmbzvfsK1C1kl-7BYLPJIRVwzPaHK';
const PHOTO_COUNT = 6;
const START_NAME = '2572';

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || 'inventory';
    const photos = listPhotos_();

    if (action === 'inventory') return json_({
      ok: true, folderId: FOLDER_ID, generatedAt: new Date().toISOString(),
      count: photos.length, photos: photos
    });

    if (action === 'peek') return json_(peekBatch_(photos));

    if (action === 'commit') {
      const firstName = String(e.parameter.firstName || '');
      const lastName = String(e.parameter.lastName || '');
      return json_(commitBatch_(photos, firstName, lastName));
    }

    return json_({ok:false, error:'Unknown action: ' + action});
  } catch (err) {
    return json_({ok:false, error:String(err && err.stack || err)});
  }
}

function listPhotos_() {
  const folder = DriveApp.getFolderById(FOLDER_ID);
  const it = folder.getFiles();
  const photos = [];
  while (it.hasNext()) {
    const file = it.next();
    if (file.isTrashed()) continue;
    const mime = file.getMimeType() || '';
    if (!/^image\//i.test(mime)) continue;
    photos.push({
      id:file.getId(), name:file.getName(), mimeType:mime,
      size:file.getSize(), modifiedTime:file.getLastUpdated().toISOString(),
      url:file.getUrl(),
      downloadUrl:'https://drive.google.com/uc?export=download&id=' + file.getId()
    });
  }
  photos.sort(function(a,b){ return naturalCompare(a.name,b.name); });
  return photos;
}

function peekBatch_(photos) {
  const props = PropertiesService.getScriptProperties();
  const last = props.getProperty('YATI_456_LAST_COMMITTED_NAME');
  let start = 0;
  if (last) {
    const at = photos.findIndex(function(p){return p.name === last;});
    if (at < 0) throw new Error('Saved cursor file is missing from folder 456: ' + last);
    start = at + 1;
  } else {
    start = photos.findIndex(function(p){return /^2572(?:\D|$)/i.test(p.name);});
    if (start < 0) throw new Error('Starting file 2572 was not found in folder 456.');
  }
  const batch = photos.slice(start, start + PHOTO_COUNT);
  if (batch.length !== PHOTO_COUNT) throw new Error('Only ' + batch.length + ' sequential photos remain; refusing incomplete video.');
  return {
    ok:true, folderId:FOLDER_ID, count:photos.length, isFirstBatch:!last,
    firstName:batch[0].name, lastName:batch[batch.length-1].name,
    nextPhotos:batch
  };
}

function commitBatch_(photos, firstName, lastName) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const current = peekBatch_(photos);
    if (current.firstName !== firstName || current.lastName !== lastName) {
      throw new Error('Cursor mismatch; no progress was saved. Expected ' +
        current.firstName + ' through ' + current.lastName + '.');
    }
    PropertiesService.getScriptProperties()
      .setProperty('YATI_456_LAST_COMMITTED_NAME', lastName);
    return {ok:true, committed:true, firstName:firstName, lastName:lastName,
      nextBatchStartsAfter:lastName};
  } finally {
    lock.releaseLock();
  }
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

function naturalCompare(a,b) {
  const aa=String(a).toLowerCase().match(/\d+|\D+/g)||[];
  const bb=String(b).toLowerCase().match(/\d+|\D+/g)||[];
  const n=Math.min(aa.length,bb.length);
  for(let i=0;i<n;i++){
    const x=aa[i],y=bb[i],xn=/^\d+$/.test(x),yn=/^\d+$/.test(y);
    if(xn&&yn){const d=Number(x)-Number(y);if(d)return d;if(x.length!==y.length)return x.length-y.length;}
    else if(x!==y)return x<y?-1:1;
  }
  return aa.length-bb.length;
}
