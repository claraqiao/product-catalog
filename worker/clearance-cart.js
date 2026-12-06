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
  'c5cd26ef-0e19-442d-a0e6-e1baaa72301d': ['2217', 590, 'L-XL', '咖啡'],
  '19fd9415-d503-4633-a630-de05eef79123': ['2218', 490, 'L-XL', '金黃'],
  '2b1deed4-8d22-4d5e-9864-7e54b5a6b953': ['2219', 790, 'L-XL', '黑'],
  '3c82c511-c21c-418a-ac5a-a939303e94f9': ['2220', 980, 'M-XL', '米'],
  '2cab4f01-7566-4e57-b0cc-bc567356ea15': ['2221', 1280, 'M-XL', '深藍'],
  '848b4f89-f645-4e1a-8f78-98dab4620ca3': ['2222', 590, 'L-2L', '黑／磚'],
  '1883d3dc-157b-4423-8db6-568a4a63d872': ['2223', 590, 'L-XL', '黑'],
  '397ff8a2-0191-4e69-9cff-345c1233309c': ['2224', 590, 'M-XL', '黑'],
  '889b4f8e-bd86-400f-9f48-e1453a5f64ce': ['2225', 790, 'F', '黑／粉／紅'],
  '1506544d-6831-4155-8fae-db1b8baa96ad': ['2226', 790, 'F', '紅／紫／卡其'],
  '38a3d9fe-bd1c-450e-8975-1d795474d180': ['2227', 790, 'M-2L', '粉／黃／藍'],
  'f85c6260-83bd-4e3b-96ed-7c93496bfedd': ['2228', 590, 'L-XL', '土黃／咖啡'],
  '5d46f665-5b34-4e6a-ad36-3a9eb92625d1': ['2229', 590, 'L-XL', '黑'],
  '648650a0-3cc1-4c3d-92ef-a3bb27b35d59': ['2230', 590, 'M-L', '咖啡'],
  '183a979a-2b69-4c4d-9f51-63daaf7b3d7b': ['2231', 790, 'L-XL', '卡其'],
  'fefc59a8-b5ca-4a8b-8ae5-65b39cc4a994': ['2232', 690, 'M-L', '藍'],
  '665150dd-91e2-4b4a-ad30-2694d42711ea': ['2233', 490, 'L-XL', '粉／果綠'],
  '43100395-3e5a-48d1-a983-637e5492c415': ['2234', 490, 'L-XL', '粉／藍／粉橘'],
  '3c2cb1c9-443f-4f70-871b-ed1b63a81a34': ['2235', 590, 'L-XL', '咖啡／粉橘'],
  '90a45fed-2099-447f-a054-20dd8eeabbea': ['2236', 590, 'L-XL', '紫'],
};

export function clearanceOffer(image, confirmed) {
  const id = clearancePhotoId(image.src || image.display_key);
  const legacy = id && Object.hasOwn(offers, id) ? offers[id] : undefined;
  const saved = confirmed?.get(id);
  const [legacyNumber, legacyPrice, legacySize, legacyColor] = legacy || [];
  // Replace an invalid leading-zero OCR result only when this photo was verified.
  const price = saved?.price > 99 ? saved.price : legacyPrice ?? saved?.price;
  if (!price) return undefined;
  const number = image.alt?.replace(/^特價照片 ?/, '') || image.alt_text?.replace(/^特價照片 ?/, '') || legacyNumber || id.slice(0, 8);
  return {sku:'sale:' + id, name:'特價 ' + number, price, series:saved?.series || legacySize || '', specification:saved?.specification || legacyColor || ''};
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
