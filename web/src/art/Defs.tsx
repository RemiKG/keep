// Defs.tsx — the shared SVG <defs> (filters, gradients, patterns), rendered once
// hidden at app root. Because SVG filter/gradient references are resolved by
// document fragment id, url(#cut) etc. work in every SVG on the page.
import { DEFS } from './svg';

export function KeepDefs() {
  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}
      dangerouslySetInnerHTML={{ __html: `<defs>${DEFS}</defs>` }}
    />
  );
}
