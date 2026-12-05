// Thu nhỏ ảnh trước khi lưu (≤ 200 KB/ảnh, sheet 08) — dùng cho ảnh QR, CCCD, đồng hồ.
export async function imageToDataUrl(file, { maxDim = 900, maxBytes = 200 * 1024, type = 'image/jpeg' } = {}) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('Không đọc được ảnh.')); i.src = url; });
    let scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    for (let n = 0; n < 6; n++) {
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      for (const q of [0.85, 0.7, 0.55]) {
        const d = c.toDataURL(type, q);
        if (d.length * 0.75 <= maxBytes) return d;
      }
      scale *= 0.75;
    }
    throw new Error('Ảnh quá lớn, hãy chụp lại gần hơn.');
  } finally { URL.revokeObjectURL(url); }
}
