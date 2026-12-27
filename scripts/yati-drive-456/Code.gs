/**
 * YATI — Google Drive 456 photo index
 * Keep the existing Apps Script web-app deployment and the existing Drive folder.
 *
 * This endpoint returns the COMPLETE image inventory. It does not shuffle,
 * exclude recent files, or truncate the inventory to eight photos.
 * The video workflow is responsible for sorting and selecting its 8-photo batch.
 */
const FOLDER_ID = '1tqHYmbzvfsK1C1kl-7BYLPJIRVwzPaHK';

function doGet() {
  const folder = DriveApp.getFolderById(FOLDER_ID);
  const iterator = folder.getFiles();
  const photos = [];

  while (iterator.hasNext()) {
    const file = iterator.next();
    if (file.isTrashed()) continue;

    const mimeType = file.getMimeType() || '';
    if (!/^image\//i.test(mimeType)) continue;

    photos.push({
      id: file.getId(),
      name: file.getName(),
      mimeType: mimeType,
      size: file.getSize(),
      modifiedTime: file.getLastUpdated().toISOString(),
      url: file.getUrl(),
      downloadUrl: 'https://drive.google.com/uc?export=download&id=' + file.getId()
    });
  }

  photos.sort(function(a, b) {
    return naturalCompare(a.name, b.name);
  });

  const payload = {
    folderId: FOLDER_ID,
    generatedAt: new Date().toISOString(),
    count: photos.length,
    photos: photos
  };

  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Natural filename ordering:
 * 2572.JPG, 2573.JPG, 2573-1.JPG, 2574.JPG ...
 */
function naturalCompare(a, b) {
  const aa = String(a).toLowerCase().match(/\d+|\D+/g) || [];
  const bb = String(b).toLowerCase().match(/\d+|\D+/g) || [];
  const length = Math.min(aa.length, bb.length);

  for (let i = 0; i < length; i++) {
    const x = aa[i];
    const y = bb[i];
    const xn = /^\d+$/.test(x);
    const yn = /^\d+$/.test(y);

    if (xn && yn) {
      const diff = Number(x) - Number(y);
      if (diff !== 0) return diff;
      if (x.length !== y.length) return x.length - y.length;
    } else if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return aa.length - bb.length;
}
