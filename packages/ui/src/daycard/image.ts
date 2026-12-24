export const CARD = { width: 1200, height: 660 };

export interface CardText {
  text: string;
  x: number;
  y: number;
  size: number;
  color: string;
}

const DARK = '#12231a';

export function cardTexts(finished: number): CardText[] {
  return [
    { text: String(finished), x: 72, y: 220, size: 190, color: DARK },
    {
      text: finished === 1 ? 'task finished' : 'tasks finished',
      x: 78,
      y: 285,
      size: 46,
      color: DARK
    },
    { text: 'today', x: 78, y: 337, size: 46, color: DARK },
    { text: 'Grown in VibeTree', x: 78, y: 618, size: 30, color: '#ffffff' }
  ];
}

/** Images cannot use the page's fonts, so the words are left out here and drawn on the canvas */
export function artworkUrl(svg: SVGSVGElement): string {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.querySelectorAll('text').forEach((text) => text.remove());
  copy.setAttribute('width', String(CARD.width));
  copy.setAttribute('height', String(CARD.height));
  const source = new XMLSerializer().serializeToString(copy);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
}

async function drawCard(svg: SVGSVGElement, texts: CardText[]): Promise<Blob> {
  const image = new Image();
  image.src = artworkUrl(svg);
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = CARD.width;
  canvas.height = CARD.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not draw the image');
  context.drawImage(image, 0, 0, CARD.width, CARD.height);
  for (const { text, x, y, size, color } of texts) {
    context.font = `700 ${size}px Gabarito, sans-serif`;
    context.fillStyle = color;
    context.fillText(text, x, y);
  }

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not draw the image'))),
      'image/png'
    )
  );
}

export async function copyCard(svg: SVGSVGElement, texts: CardText[]): Promise<void> {
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': drawCard(svg, texts) })]);
}
