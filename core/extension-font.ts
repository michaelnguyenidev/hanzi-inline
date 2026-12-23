import { browser } from 'wxt/browser';

// Loading a font file of the extension's own package into the page (methods Đổi font and Ruby). The browser fetches it from the
// extension URL; if the page refuses that, the content script reads the same bytes and hands them over (a page's CSP
// does not apply to bytes). Nothing here touches `document.fonts`: the caller adds the face and removes it again.

export interface FontFile {
  family: string;
  path: string; // in the package, e.g. `/fonts/x.woff2`; it must be web-accessible
  format: 'woff2' | 'truetype';
  descriptors?: FontFaceDescriptors;
}

export type LoadMode = 'url' | 'buffer';

const urlOf = (file: FontFile) => browser.runtime.getURL(file.path as never);

/** A face that the browser fetches by URL, when it is first drawn or when `load()` is called. */
export function urlFace(file: FontFile): FontFace {
  return new FontFace(file.family, `url(${urlOf(file)}) format('${file.format}')`, file.descriptors);
}

/** Load `face` (from `urlFace(file)`). If the URL is refused, the loaded face returned is a new one, made from the bytes. */
export async function loadFace(file: FontFile, face: FontFace = urlFace(file)): Promise<{ face: FontFace; mode: LoadMode }> {
  try {
    return { face: await face.load(), mode: 'url' };
  } catch {
    const response = await fetch(urlOf(file));
    if (!response.ok) throw new Error(`${file.path}: HTTP ${response.status}`);
    const fromBytes = new FontFace(file.family, await response.arrayBuffer(), file.descriptors);
    return { face: await fromBytes.load(), mode: 'buffer' };
  }
}
