import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { API_URL } from './config';

const MAX_SIDE = 1600;

/**
 * Make a phone photo small before upload: longest side 1600 px, JPEG quality 0.7
 * (a 4 MB camera photo becomes ~300 KB, still sharp enough to read a prescription).
 * Returns { uri, name, type }. PDFs are sent as they are.
 */
export async function preparePrescriptionFile(asset) {
  const type = asset.mimeType || asset.type || '';
  const isPdf = type === 'application/pdf' || /\.pdf$/i.test(asset.name || asset.fileName || asset.uri || '');
  if (isPdf) return { uri: asset.uri, name: asset.name || asset.fileName || 'prescription.pdf', type: 'application/pdf', kind: 'pdf' };
  try {
    const ctx = ImageManipulator.manipulate(asset.uri);
    const w = Number(asset.width) || 0;
    const h = Number(asset.height) || 0;
    if (Math.max(w, h) > MAX_SIDE) ctx.resize(w >= h ? { width: MAX_SIDE } : { height: MAX_SIDE });
    const img = await ctx.renderAsync();
    const out = await img.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
    return { uri: out.uri, name: `prescription_${Date.now()}.jpg`, type: 'image/jpeg', kind: 'image' };
  } catch {
    // could not shrink it (odd format): send the original, the server takes up to 10 MB
    return { uri: asset.uri, name: asset.fileName || asset.name || 'prescription.jpg', type: type || 'image/jpeg', kind: 'image' };
  }
}

/**
 * Upload one prescription file with progress (0..1). Resolves { publicId, kind, previewUrl }.
 * XMLHttpRequest is used (not fetch) because only it reports upload progress.
 * Returns { promise, abort }.
 */
export function uploadPrescriptionFile(file, token, onProgress) {
  const xhr = new XMLHttpRequest();
  const promise = new Promise((resolve, reject) => {
    xhr.open('POST', `${API_URL}/shop/prescription`);
    if (token) xhr.setRequestHeader('authorization', `Bearer ${token}`);
    xhr.setRequestHeader('accept', 'application/json');
    xhr.timeout = 120000;
    if (xhr.upload) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total) onProgress?.(Math.min(0.99, e.loaded / e.total));
      };
    }
    xhr.onload = () => {
      let json = {};
      try {
        json = JSON.parse(xhr.responseText || '{}');
      } catch {
        // not JSON
      }
      if (xhr.status >= 200 && xhr.status < 300 && json?.data?.publicId) {
        onProgress?.(1);
        resolve(json.data);
      } else {
        reject(new Error(json?.message || 'ছবি আপলোড হয়নি। আবার চেষ্টা করুন।'));
      }
    };
    xhr.onerror = () => reject(new Error('ইন্টারনেট সংযোগ নেই। আবার চেষ্টা করুন।'));
    xhr.ontimeout = () => reject(new Error('আপলোডে অনেক সময় লাগছে। আবার চেষ্টা করুন।'));
    xhr.onabort = () => reject(new Error('aborted'));
    const form = new FormData();
    form.append('file', { uri: file.uri, name: file.name, type: file.type });
    xhr.send(form);
  });
  return { promise, abort: () => xhr.abort() };
}
