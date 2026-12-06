// Prices are transcribed from the right side of each verified clearance photo.
const offers = {
  '3e6fbcee-1a81-45bc-b3a5-dd40d1ad2b4f': ['2204', 590, 'L-2L', '卡其'],
  '5e13e56a-08f6-4e89-a79c-b9dd108a5709': ['2202', 490, 'L-XL', '土黃／磚'],
  '1f69e7f3-b2d7-4cac-b59a-54bc053970db': ['2103', 590, 'XL-3L', '紫／橘／桃紅'],
  '69800411-8508-4048-b4ec-2f6514ba5868': ['2214', 790, 'L-XL', '深藍'],
  '020f071d-0d28-45cf-b36d-5316d9626521': ['2210', 590, 'M-L', '咖啡'],
  '80052f96-8ab6-4a85-8c98-3b7805816b29': ['2216', 590, 'M', '黑／黃'],
  'c77347c5-fbb5-4cb9-8193-9f894b57cf70': ['2208', 590, 'M-XL', '黑／咖啡'],
  '712e2bbe-5192-45aa-b2ec-d7d89b69d02a': ['2206', 590, 'L-XL', '黑／咖啡'],
  '29c77389-92db-4f70-ad38-133bec88271f': ['2212', 790, 'L-XL', '紫／棗紅'],
  'eb410a1f-f9b6-4ac2-8f90-62d241d58ad5': ['2170', 590, 'F', '黑'],
  'fe54cbe4-8514-4b41-bb3e-245f60882291': ['2215', 590, 'L-XL', '土黃'],
  '4968ec65-bdab-400c-906a-ba2bd17ea281': ['2207', 490, 'L-XL', '咖啡'],
  '5445bade-5800-4c63-8739-ec27928d19a3': ['2209', 590, 'M-XL', '黑'],
  '9dcb5203-5083-4a3b-b0df-c9a64b5d2236': ['2201', 590, 'L-XL', '粉／咖啡'],
  '473db9a9-0431-4fbe-b931-17f429289255': ['2098', 690, 'L-2L', '黑／咖啡'],
  '46fccfbd-0ef2-4e27-a6fe-308d6bbf66d9': ['2211', 790, 'L-XL', '黑／芥黃'],
  '7d1d709b-6326-4351-8a7e-84c594af8628': ['2213', 790, 'L-XL', '黑／綠'],
  'de270b75-1aa2-4f66-91c1-539a51996aba': ['2125', 590, 'L-2L', '紅／粉橘'],
  'acd57e56-b96f-4d27-ab8e-dee092f6aabc': ['2205', 590, 'L-XL', '粉／卡其'],
  'f69ec367-bece-4052-8f4c-79e4c35ee71b': ['2203', 590, 'L-XL', '黑'],
};

export function clearanceOffer(image, confirmed) {
  const id = clearancePhotoId(image.src || image.display_key);
  const legacy = id && Object.hasOwn(offers, id) ? offers[id] : undefined;
  const saved = confirmed?.get(id);
  const [legacyNumber, legacyPrice, legacySize, legacyColor] = legacy || [];
  const price = saved?.price ?? legacyPrice;
  if (!price) return undefined;
  const number = image.alt?.replace(/^特價照片 ?/, '') || image.alt_text?.replace(/^特價照片 ?/, '') || legacyNumber || id.slice(0, 8);
  return {sku:'sale:' + id, name:'特價 ' + number, price, series:saved?.series ?? legacySize ?? '', specification:saved?.specification ?? legacyColor ?? ''};
}

export function clearancePhotoId(path) {
  return path?.match(/\/([a-f0-9-]{36})\.[a-z0-9]+$/i)?.[1];
}

export async function confirmedClearanceOffers(db) {
  const {results = []} = await db.prepare(
    "SELECT key,value FROM app_settings WHERE key >= 'sale_offer:' AND key < 'sale_offer;'"
  ).all();
  return new Map(results.map(row => [row.key.slice('sale_offer:'.length), JSON.parse(row.value)]));
}
