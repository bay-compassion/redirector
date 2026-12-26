// Always encode the public redirector, including during local previews.
const origin = 'https://go.thebaycompassion.org';
const link = document.querySelector('#link');
const preview = document.querySelector('#preview');
const status = document.querySelector('#status');
const svgButton = document.querySelector('#svg');
const pngButton = document.querySelector('#png');
const nfcHelp = document.querySelector('#nfc-help');
const nfcButton = document.querySelector('#nfc-write');
const nfcStatus = document.querySelector('#nfc-status');
const canWriteNfc = window.isSecureContext && window.top === window &&
  typeof window.NDEFReader?.prototype.write === 'function';
let code;
let svg;
let nfcWrite;

function selectedUrl() {
  return origin + link.value;
}

function generate() {
  const url = selectedUrl();
  document.querySelector('#url').textContent = url;
  preview.replaceChildren();
  svgButton.disabled = pngButton.disabled = true;
  try {
    code = qrcode(0, 'M');
    code.addData(url, 'Byte');
    code.make();
    // Four modules of white space on every side are included in both exports.
    svg = code.createSvgTag({ cellSize: 8, margin: 32, scalable: true });
    preview.innerHTML = svg;
    status.textContent = 'Ready to download.';
    svgButton.disabled = pngButton.disabled = false;
  } catch (error) {
    status.textContent = 'Could not generate the QR code. Reload the page and try again.';
    console.error(error);
  }
}

function download(blob, extension, path = link.value) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `bay-compassion-${path.split('/').filter(Boolean).join('-') || 'home'}.${extension}`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

svgButton.addEventListener('click', () => {
  download(new Blob([svg], { type: 'image/svg+xml' }), 'svg');
});

pngButton.addEventListener('click', () => {
  const canvas = document.createElement('canvas');
  const modules = code.getModuleCount();
  // Integer-sized modules keep the exported pixels crisp (at least 1024px).
  const scale = Math.ceil(1024 / (modules + 8));
  canvas.width = canvas.height = (modules + 8) * scale;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#000';
  for (let row = 0; row < modules; row++) {
    for (let col = 0; col < modules; col++) {
      if (code.isDark(row, col)) {
        context.fillRect((col + 4) * scale, (row + 4) * scale, scale, scale);
      }
    }
  }
  // Capture the filename while this code is still selected.
  const selection = link.value;
  canvas.toBlob((blob) => {
    if (!blob) {
      status.textContent = 'Could not export PNG. Try downloading SVG instead.';
      return;
    }
    download(blob, 'png', selection);
  }, 'image/png');
});

nfcHelp.textContent = canWriteNfc
  ? 'Turn on NFC and use a writable NFC tag. Writing replaces any content already on the tag.'
  : 'To write a tag, open the live QR page directly in Chrome on an Android phone with NFC.';
nfcButton.disabled = !canWriteNfc;

nfcButton.addEventListener('click', async () => {
  if (nfcWrite) {
    nfcWrite.abort();
    nfcButton.disabled = true;
    nfcStatus.textContent = 'Write canceled.';
    return;
  }
  if (!canWriteNfc) return;

  const controller = new AbortController();
  nfcWrite = controller;
  nfcButton.textContent = 'Cancel NFC write';
  nfcStatus.textContent = 'Allow NFC access if prompted, then hold the back of your phone against the tag.';
  try {
    await new window.NDEFReader().write({
      records: [{ recordType: 'url', data: selectedUrl() }],
    }, { overwrite: true, signal: controller.signal });
    if (!controller.signal.aborted) {
      nfcStatus.textContent = 'Link written. Move your phone away, then tap the tag again to test it.';
    }
  } catch (error) {
    if (controller.signal.aborted) return;
    if (error.name === 'NotAllowedError') {
      nfcStatus.textContent = 'Allow NFC access in Chrome’s site settings and try again.';
    } else if (error.name === 'NotReadableError' || error.name === 'NotSupportedError') {
      nfcStatus.textContent = 'Check that NFC is on and that your phone and tag support NFC writing.';
    } else {
      nfcStatus.textContent = 'Could not write the tag. Check that it is writable and hold your phone against it again.';
    }
  } finally {
    nfcWrite = undefined;
    nfcButton.textContent = 'Write NFC tag';
    nfcButton.disabled = false;
  }
});

function updateSelection() {
  if (nfcWrite) {
    nfcWrite.abort();
    nfcButton.disabled = true;
  }
  nfcStatus.textContent = '';
  generate();
}

link.addEventListener('change', updateSelection);
updateSelection();
