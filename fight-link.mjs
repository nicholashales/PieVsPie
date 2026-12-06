// The old long QR URL remains valid; compact links use /m?m=...&r=...&w=...#t=...
// The bearer credential stays in the fragment, which is not sent in HTTP URLs.
export function parseFightLink(search, hash) {
  const query = new URLSearchParams(search);
  const fragment = new URLSearchParams(hash.replace(/^#/, ''));
  const pick = (params, long, short) => {
    const a = params.getAll(long), b = params.getAll(short);
    if (a.length + b.length > 1) return null; // ambiguous or repeated fields
    return a[0] ?? b[0] ?? null;
  };
  const code = pick(query, 'code', 'm') ?? '';
  const red = pick(query, 'red', 'r'), white = pick(query, 'white', 'w');
  const token = pick(fragment, 'token', 't');
  const qrLink = ['red','r','white','w'].some(k=>query.has(k)) || ['token','t'].some(k=>fragment.has(k));
  const valid = /^\d{4}$/.test(code) && /^\d{1,2}$/.test(red ?? '') && /^\d{1,2}$/.test(white ?? '') &&
    Number(red)>=1 && Number(red)<=50 && Number(white)>=1 && Number(white)<=50 && red!==white &&
    /^(?:[A-Za-z0-9_-]{16}|[A-Za-z0-9_-]{32})$/.test(token ?? '');
  return {code, qrLink, proof:valid?{redId:Number(red),whiteId:Number(white),token}:null};
}
