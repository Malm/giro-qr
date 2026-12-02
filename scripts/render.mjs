import { readdirSync, readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import * as canvas from '@napi-rs/canvas';
import jsQR from 'jsqr';
import { z } from 'zod';
import { buildPaymentQrPayload, PaymentForQrSchema } from './invoice-payload.ts';

const require = createRequire(import.meta.url);
const { QRCodeStyling } = require('qr-code-styling-node/lib/qr-code-styling.common.js');

const bundledEmojiIcons = {
  '🎒': '1f392.png',
  '🎾': '1f3be.png',
  '⚡': '26a1.png',
  '🏠': '1f3e0.png',
  '🧾': '1f9fe.png',
};

const numericField = z.string().regex(/^[0-9][0-9\s-]*$/u);
const invoiceSchema = PaymentForQrSchema.extend({
  recipient: z.string().trim().min(1).max(200),
  summary: z.string().trim().min(1).max(200).optional(),
  currency: z.literal('SEK'),
  dueDate: z.iso.date(),
  invoiceDate: z.iso.date().optional(),
  recipientOrgNumber: numericField.optional(),
  bankgiro: numericField.optional(),
  plusgiro: numericField.optional(),
  ocr: numericField.refine((value) => /^\d{2,25}$/.test(value.replace(/[^\d]/g, ''))).optional(),
  reference: z.string().trim().min(1).max(200).optional(),
}).refine((invoice) => Boolean(invoice.bankgiro) !== Boolean(invoice.plusgiro), {
  message: 'Ange exakt ett av bankgiro och plusgiro.',
});

const demoInvoice = {
  title: 'Fritidsavgift',
  recipient: 'Ängens fritids',
  summary: 'Fritidsavgift · oktober 2026',
  recipientOrgNumber: '000000-0000',
  amountMinorUnits: 87500,
  currency: 'SEK',
  dueDate: '2026-12-29',
  invoiceDate: '2026-12-02',
  bankgiro: '1234-5678',
  ocr: '00123456789',
};

const width = 900;
const panelWidth = 462;
const inset = 44;
const textWidth = panelWidth - 2 * inset;
const qrSize = 414;
const paper = '#FFFFFF';
const billingPanel = '#F1F1F3';
const textInk = '#24262B';
const secondaryInk = '#505258';
const qrInk = '#000000';
const edge = '#D5D6DB';
const scanText = '#454850';
const fonts = {
  display: {
    file: 'BricolageGrotesque96pt-SemiBold.ttf', family: 'Faktura Display', weight: 600,
  },
  text: {
    file: 'BricolageGrotesque-Regular.ttf', family: 'Faktura Text', weight: 400,
  },
  digits: {
    file: 'CommitMono-700-Regular.ttf', family: 'Faktura Digits', weight: 700,
  },
};
const graphemes = new Intl.Segmenter('sv', { granularity: 'grapheme' });
const amountFormat = new Intl.NumberFormat('sv-SE', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const dateFormat = new Intl.DateTimeFormat('sv-SE', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

function lightLogoBackground(image) {
  const size = 48;
  const ctx = canvas.createCanvas(size, size).getContext('2d');
  ctx.drawImage(image, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);
  const corners = [0, size - 1, size * (size - 1), size * size - 1]
    .map((pixel) => [...data.subarray(pixel * 4, pixel * 4 + 3)]);
  const background = corners[0].map((_, channel) =>
    Math.round(corners.reduce((sum, corner) => sum + corner[channel], 0) / corners.length)
  );
  if (corners.some((corner) =>
    Math.min(...corner) < 236 ||
    Math.max(...corner) - Math.min(...corner) > 16 ||
    corner.some((value, channel) => Math.abs(value - background[channel]) > 12)
  )) return null;

  // Measure the visible artwork so that the round plate clips only the background.
  let artworkRadius = 0;
  for (let pixel = 0; pixel < size * size; pixel++) {
    const index = pixel * 4;
    if (data[index + 3] < 250) return null;
    if (background.every((value, channel) => Math.abs(value - data[index + channel]) <= 18)) continue;
    const x = ((pixel % size + 0.5) / size - 0.5) * image.width;
    const y = ((Math.floor(pixel / size) + 0.5) / size - 0.5) * image.height;
    artworkRadius = Math.max(artworkRadius, Math.hypot(x, y));
  }
  return { color: `rgb(${background.join(', ')})`, artworkRadius };
}

async function loadEmojiMark(emoji) {
  const symbol = emoji.trim().replace(/[\uFE0E\uFE0F]/gu, '');
  if (!symbol) return null;

  if (!Object.hasOwn(bundledEmojiIcons, symbol)) {
    const directory = dirname(require.resolve('@twemoji/svg/package.json'));
    const codepoints = Array.from(symbol, (character) => character.codePointAt(0).toString(16)).join('-');
    const filename = readdirSync(directory).find((file) =>
      file.replace(/-fe0f(?=[-.])/g, '') === `${codepoints}.svg`
    );
    if (filename) return { image: await canvas.loadImage(readFileSync(join(directory, filename))) };
    process.stderr.write('Emojin saknas i det lokala biblioteket. Använder 🧾.\n');
  }

  const filename = bundledEmojiIcons[symbol] ?? bundledEmojiIcons['🧾'];
  const asset = new URL('../assets/emoji/' + filename, import.meta.url);
  return { image: await canvas.loadImage(readFileSync(asset)) };
}

async function loadSenderMark(logo, emoji) {
  if (logo) {
    try {
      const bytes = readFileSync(logo);
      const png = bytes.toString('hex', 0, 8) === '89504e470d0a1a0a';
      const jpeg = bytes.toString('hex', 0, 3) === 'ffd8ff';
      const webp = bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
      if (png || jpeg || webp) {
        const image = await canvas.loadImage(bytes);
        if (image.width > 0 && image.height > 0) {
          return { image, background: lightLogoBackground(image) };
        }
      }
    } catch {
      // A broken logo must not prevent rendering the payment card.
    }
    process.stderr.write('Logotypen kunde inte läsas som PNG, JPEG eller WebP.\n');
  }
  return emoji ? loadEmojiMark(emoji) : null;
}

async function drawQr(payload, styled) {
  const qr = new QRCodeStyling({
    width: qrSize,
    height: qrSize,
    margin: 28,
    type: 'canvas',
    data: payload,
    nodeCanvas: canvas,
    qrOptions: { errorCorrectionLevel: 'M', mode: 'Byte' },
    dotsOptions: { type: styled ? 'rounded' : 'square', color: qrInk },
    cornersSquareOptions: { type: 'square', color: qrInk },
    cornersDotOptions: { type: 'square', color: qrInk },
    backgroundOptions: { color: paper },
  });
  const image = await qr.getRawData('png');
  if (!Buffer.isBuffer(image)) throw new Error('Kunde inte rendera QR-koden som PNG.');
  return canvas.loadImage(image);
}

function registerFonts() {
  for (const { file, family } of Object.values(fonts)) {
    const path = fileURLToPath(new URL('../assets/fonts/' + file, import.meta.url));
    if (!canvas.GlobalFonts.registerFromPath(path, family)) {
      throw new Error(`Kunde inte läsa det medföljande typsnittet ${file}.`);
    }
  }
}

function font(role, size) {
  const { family, weight } = fonts[role];
  return `${weight} ${size}px "${family}"`;
}

function text(ctx, value, x, y, {
  role = 'text', size = 22, color = scanText, align = 'left',
} = {}) {
  ctx.font = font(role, size);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(value, x, y);
}

function line(ctx, x, y, length, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, length, 1);
}

function wrapText(ctx, value) {
  const lines = [];
  let line = '';
  for (const word of value.split(/\s+/u)) {
    const combined = line ? `${line} ${word}` : word;
    if (ctx.measureText(combined).width <= textWidth) {
      line = combined;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const { segment } of graphemes.segment(word)) {
      if (line && ctx.measureText(line + segment).width > textWidth) {
        lines.push(line);
        line = '';
      }
      line += segment;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function shortenLine(ctx, value, maxWidth) {
  const normalized = value.replace(/\s+/gu, ' ').trim();
  if (ctx.measureText(normalized).width <= maxWidth) return normalized;
  let clipped = '';
  for (const { segment } of graphemes.segment(normalized)) {
    if (ctx.measureText(clipped + segment + '…').width > maxWidth) break;
    clipped += segment;
  }
  return clipped.trimEnd() + '…';
}

function drawSenderMark(ctx, { image, background }, x, y, size) {
  let scale = size / Math.max(image.width, image.height);
  ctx.save();
  if (background) {
    const radius = size / 2 + 2;
    if (background.artworkRadius > 0) scale = Math.min(scale, (radius - 3) / background.artworkRadius);
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = background.color;
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.stroke();
    ctx.clip();
  }
  const width = image.width * scale;
  const height = image.height * scale;
  ctx.drawImage(image, x - width / 2, y - height / 2, width, height);
  ctx.restore();
}

function drawSender(ctx, invoice, mark) {
  const markSize = 38;
  const markGap = 12;
  const offset = mark ? markSize + markGap : 0;
  const available = textWidth - offset;
  const x = inset + offset;
  const maxSize = 46;
  ctx.font = font('display', maxSize);
  const titleWidth = ctx.measureText(invoice.recipient.replace(/\s+/gu, ' ')).width;
  const size = Math.max(32, Math.min(maxSize, Math.floor(maxSize * available / titleWidth)));
  ctx.font = font('display', size);
  const title = shortenLine(ctx, invoice.recipient, available);
  if (mark) drawSenderMark(ctx, mark, inset + markSize / 2, 103 - size * 0.34, markSize);
  text(ctx, title, x, 103, { role: 'display', size, color: textInk });
  if (invoice.summary) {
    ctx.font = font('text', 20);
    const summary = shortenLine(ctx, invoice.summary, available);
    text(ctx, summary, x, 139, { size: 20, color: secondaryInk });
  }
}

function measureRows(ctx, fields, firstBaseline) {
  let y = firstBaseline;
  return fields.map(({ label, value, role }) => {
    ctx.font = font('text', 21);
    const labelWidth = ctx.measureText(label).width;
    const size = role === 'digits' ? 24 : 23;
    ctx.font = font(role, size);
    const stacked = labelWidth + 24 + ctx.measureText(value).width > textWidth;
    const values = stacked ? wrapText(ctx, value) : [value];
    const labelY = y;
    const valueY = y + (stacked ? 36 : 0);
    const bottom = valueY + (values.length - 1) * 32;
    y = bottom + 75;
    return { label, role, size, labelY, valueY, values, bottom };
  });
}

function drawAmount(ctx, invoice, y) {
  const value = amountFormat.format(invoice.amountMinorUnits / 100);
  const maxSize = 70;
  ctx.font = font('digits', maxSize);
  const digitWidth = ctx.measureText(value).width;
  ctx.font = font('text', 28);
  const suffix = 'kr';
  const gap = 14;
  const available = textWidth - ctx.measureText(suffix).width - gap;
  const size = Math.min(maxSize, Math.floor(maxSize * available / digitWidth));
  text(ctx, value, inset, y, { role: 'digits', size, color: textInk });
  const numberEdge = inset + ctx.measureText(value).width;
  text(ctx, suffix, numberEdge + gap, y, { size: 28, color: textInk });
}

function drawCard(invoice, fields, qrImage, mark, demo) {
  const measure = canvas.createCanvas(1, 1).getContext('2d');
  const amountY = invoice.summary ? 217 : 201;
  const due = dateFormat.format(new Date(invoice.dueDate));
  const details = [
    { label: fields.pt === 'BG' ? 'Bankgiro' : 'Plusgiro', value: fields.acc, role: 'digits' },
    ...(fields.iref
      ? [{ label: invoice.ocr ? 'OCR' : 'Meddelande', value: fields.iref, role: invoice.ocr ? 'digits' : 'text' }]
      : []),
    { label: 'Förfallodatum', value: due, role: 'text' },
  ];
  const rows = measureRows(measure, details, amountY + 89);
  const height = Math.max(544, rows.at(-1).bottom + 82);

  const card = canvas.createCanvas(width, height);
  const ctx = card.getContext('2d');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = billingPanel;
  ctx.fillRect(0, 0, panelWidth, height);
  ctx.fillStyle = edge;
  ctx.fillRect(panelWidth, 0, 1, height);

  drawSender(ctx, invoice, mark);
  drawAmount(ctx, invoice, amountY);
  line(ctx, inset, amountY + 34, textWidth, edge);
  rows.forEach(({ label, role, size, values, labelY, valueY, bottom }, index) => {
    text(ctx, label, inset, labelY, { size: 21, color: secondaryInk });
    values.forEach((value, lineIndex) => {
      text(ctx, value, panelWidth - inset, valueY + lineIndex * 32, {
        role, size, color: textInk, align: 'right',
      });
    });
    if (index < rows.length - 1) line(ctx, inset, bottom + 24, textWidth, edge);
  });

  const center = panelWidth + (width - panelWidth) / 2;
  const qrY = 76 + Math.round((height - 544) / 2);
  if (demo) {
    text(ctx, 'Exempel · betala inte', width - inset, 48, {
      size: 19, align: 'right',
    });
  }
  ctx.drawImage(qrImage, center - qrSize / 2, qrY);
  text(ctx, 'Skanna i bankappen', center, qrY + qrSize + 16, {
    size: 22, align: 'center',
  });

  ctx.strokeStyle = edge;
  ctx.strokeRect(0.5, 0.5, width - 1, height - 1);
  return card;
}

async function renderVerifiedCard(invoice, payload, mark, demo) {
  // The QR library uses a legacy byte encoder. JSON escapes preserve Unicode under any ASCII-compatible decoding.
  const encoded = payload.replace(/[^\x00-\x7f]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);
  const fields = JSON.parse(payload);
  for (const styled of [true, false]) {
    const qr = await drawQr(encoded, styled);
    const card = drawCard(invoice, fields, qr, mark, demo);
    const { width, height } = card;
    const pixels = card.getContext('2d').getImageData(0, 0, width, height).data;
    if (jsQR(pixels, width, height)?.data === encoded) return card.toBuffer('image/png');
  }
  throw new Error('QR-koden kunde inte läsas tillbaka från fakturabilden.');
}

try {
  const { values } = parseArgs({
    options: {
      input: { type: 'string' },
      out: { type: 'string' },
      logo: { type: 'string' },
      emoji: { type: 'string' },
      demo: { type: 'boolean' },
    },
  });
  if (!values.out?.toLowerCase().endsWith('.png')) throw new Error('Ange --out med filändelsen .png.');
  const bundledDemo = values.demo && !values.input;
  const input = bundledDemo ? demoInvoice : JSON.parse(readFileSync(values.input ?? 0, 'utf8'));
  const validated = invoiceSchema.safeParse(input);
  if (!validated.success) {
    const fields = validated.error.issues.map(({ path, message }) => path.join('.') || message);
    throw new Error(`Kontrollera fakturauppgifterna (${fields.join(', ')}).`);
  }
  const payload = buildPaymentQrPayload(validated.data);
  registerFonts();
  const mark = await loadSenderMark(values.logo, values.emoji ?? (bundledDemo ? '🎒' : undefined));
  const png = await renderVerifiedCard(validated.data, payload, mark, values.demo);
  await writeFile(values.out, png, { flag: 'wx', mode: 0o600 });
  process.stdout.write(values.out + '\n');
} catch (error) {
  process.stderr.write((error.code ? `Kunde inte skapa bilden (${error.code}).` : error.message) + '\n');
  process.exitCode = 1;
}
